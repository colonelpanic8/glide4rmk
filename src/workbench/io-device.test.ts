import { describe, expect, it, vi } from "vitest";
import { glove80Board } from "../session/mock/glove80";
import { plain36Board } from "../session/mock/plain36";
import { unsupported } from "../session/unsupported";
import { withTestWorkbench, type TestBoard } from "../test/harness";
import { deviceOf } from "../model/device-state";

// Device settings skip the draft (ADR 0056): at once, in both modes, no Undo step.
describe("device settings go through io, outside the draft", () => {
  it.each(["draft", "live"] as const)("in %s, a Glove80 switches and forgets profiles at once and reads the connection back", async (mode) => {
    await withTestWorkbench(glove80Board, { mode }, async ({ io, session, state }) => {
      expect(await io.switchBleProfile(2)).toEqual({ ok: true });
      expect((await session.device.connectionStatus()).selected).toBe(2);
      expect(deviceOf(state()).connection?.selected).toBe(2);
      expect(await io.forgetAllBleProfiles()).toEqual({ ok: true });
      expect((await session.device.connectionStatus()).ble.every((profile) => !profile.bonded)).toBe(true);
      expect(await io.setFollowCable(true)).toEqual({ ok: true });
      expect(await session.device.autoSwitchTransport()).toBe(true);
      const policy = { powered: 3, battery: 7, override_latency: undefined };
      const latency = await io.setSplitLatency(policy);
      expect(latency.ok && latency.state.policy).toMatchObject({ powered: 3, battery: 7 });
      expect(state().history.past).toHaveLength(0);
      expect(state().basedOn).toEqual([]);
    });
  });

  it("refuses a profile the keyboard does not have", async () => {
    await withTestWorkbench(glove80Board, { mode: "live" }, async ({ io }) => {
      const result = await io.switchBleProfile(99);
      expect(result).toEqual({ ok: false, message: "This keyboard has no Bluetooth profile 99" });
    });
  });

  const WITHOUT: Array<[string, TestBoard, string]> = [
    ["the plain 36 (no Bluetooth, no split)", plain36Board, "This keyboard has no Bluetooth"],
    ["a Glove80 file", { fixture: "plain" }, "Bluetooth settings need a connected keyboard"],
    ["a Glove80 file without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }, "Bluetooth settings need a connected keyboard"],
  ];

  it.each(WITHOUT)("on %s, refuses every one and writes nothing", async (_, board, message) => {
    await withTestWorkbench(board, { mode: "live" }, async ({ io, dispatched }) => {
      const before = dispatched.length;
      for (const result of [await io.switchBleProfile(0), await io.forgetBleProfile(0), await io.forgetAllBleProfiles(), await io.setFollowCable(true)]) {
        expect(result).toEqual({ ok: false, message });
      }
      expect((await io.setSplitLatency({ powered: 1, battery: 1, override_latency: undefined })).ok).toBe(false);
      expect(dispatched.length).toBe(before);
    });
  });

  it("refreshes maintenance mode and split transport into state.device and after split-latency writes", async () => {
    const initialSplit = { auto: true, forced: "Auto" as const, cable_detected: false, wired_active: false };
    await withTestWorkbench({ ...glove80Board, splitTransport: initialSplit }, { mode: "draft" }, async ({ io, session, state }) => {
      expect(deviceOf(state()).maintenanceMode).toEqual({ enabled: true, default_enabled: true });
      expect(deviceOf(state()).splitTransport).toEqual(initialSplit);

      const locked = { enabled: false, default_enabled: true };
      const wired = { auto: true, forced: "Wired" as const, cable_detected: true, wired_active: true };
      vi.spyOn(session.device, "maintenanceMode").mockResolvedValue(locked);
      vi.spyOn(session.device, "splitTransport").mockResolvedValue(wired);

      await io.refreshDeviceState();
      expect(deviceOf(state()).maintenanceMode).toEqual(locked);
      expect(deviceOf(state()).splitTransport).toEqual(wired);

      const bleForced = { auto: true, forced: "Ble" as const, cable_detected: true, wired_active: false };
      vi.spyOn(session.device, "splitTransport").mockResolvedValue(bleForced);
      const latency = await io.setSplitLatency({ powered: 1, battery: 4, override_latency: undefined });
      expect(latency.ok).toBe(true);
      expect(deviceOf(state()).splitTransport).toEqual(bleForced);
    });
  });

  it("latches off unsupported refresh reads and preserves state across transient errors", async () => {
    await withTestWorkbench(glove80Board, { mode: "live" }, async ({ io, session, state }) => {
      const maintSpy = vi.spyOn(session.device, "maintenanceMode").mockRejectedValue(new Error("transient hiccup"));
      const splitSpy = vi.spyOn(session.device, "splitTransport").mockRejectedValue(unsupported("split transport"));

      await io.refreshDeviceState();
      expect(deviceOf(state()).maintenanceMode).toEqual({ enabled: true, default_enabled: true });
      expect(maintSpy).toHaveBeenCalledTimes(1);
      expect(splitSpy).toHaveBeenCalledTimes(1);

      // Unsupported splitTransport is latched off; transient maintenanceMode retries and recovers.
      maintSpy.mockResolvedValue({ enabled: false, default_enabled: true });
      await io.refreshDeviceState();
      expect(deviceOf(state()).maintenanceMode).toEqual({ enabled: false, default_enabled: true });
      expect(maintSpy).toHaveBeenCalledTimes(2);
      expect(splitSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("does not poll split transport on a non-split board or either endpoint offline", async () => {
    await withTestWorkbench(plain36Board, { mode: "live" }, async ({ io, session, state }) => {
      const splitSpy = vi.spyOn(session.device, "splitTransport");
      vi.spyOn(session.device, "maintenanceMode").mockResolvedValue({ enabled: false, default_enabled: true });
      await io.refreshDeviceState();
      expect(deviceOf(state()).maintenanceMode).toEqual({ enabled: false, default_enabled: true });
      expect(deviceOf(state()).splitTransport).toBeNull();
      expect(splitSpy).not.toHaveBeenCalled();
    });

    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ io, session, state }) => {
      const maintSpy = vi.spyOn(session.device, "maintenanceMode");
      const splitSpy = vi.spyOn(session.device, "splitTransport");
      await io.refreshDeviceState();
      expect(deviceOf(state()).maintenanceMode).toBeNull();
      expect(deviceOf(state()).splitTransport).toBeNull();
      expect(maintSpy).not.toHaveBeenCalled();
      expect(splitSpy).not.toHaveBeenCalled();
    });
  });
});

import { describe, expect, it } from "vitest";
import { glove80Board } from "../session/mock/glove80";
import { plain36Board } from "../session/mock/plain36";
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
});

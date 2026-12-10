// @vitest-environment happy-dom
// The Device screen's own settings (ADR 0056): Bluetooth profiles and Follow the
// cable go through io at once in either mode; a board without Bluetooth or a
// split shows none of them.

import { describe, expect, it, vi } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { mountWorkbench } from "../../test/mount";
import { DeviceMode } from "./DeviceMode";
import { termFor } from "../terms";

describe("the Device screen's own settings", () => {
  it("switches a Glove80's Bluetooth profile and turns on Follow the cable, in Draft, with nothing drafted", async () => {
    const page = await mountWorkbench(<DeviceMode />, { board: glove80Board, mode: "draft" });
    await page.until(() => page.shows(termFor("device.followCable", "technical")), "the auto-switch row");
    await page.click(page.button("Switch", 1));
    await page.until(() => page.state().device.connection?.selected === 2, "profile 2 selected");
    expect((await page.bench.session.device.connectionStatus()).selected).toBe(2);
    const follow = page.page.querySelector('input[type="checkbox"]')!;
    await page.click(follow);
    await page.until(() => (follow as HTMLInputElement).checked, "Follow the cable on");
    expect(await page.bench.session.device.autoSwitchTransport()).toBe(true);
    expect(page.state().history.past).toHaveLength(0);
    expect(page.shows("Split link latency")).toBe(true);
  });

  it("shows no Bluetooth, Follow the cable or split link on the plain 36", async () => {
    const page = await mountWorkbench(<DeviceMode />, { board: plain36Board, mode: "live" });
    await page.wait(50);
    for (const hidden of [termFor("device.followCable", "technical"), termFor("ble.forgetAll", "technical"), "Split link latency", termFor("ble.peripherals", "technical"), "BLE"]) expect(page.shows(hidden)).toBe(false);
  });

  it("shows none of them for a Glove80 file without lighting or pointing", async () => {
    const page = await mountWorkbench(<DeviceMode />, { fixture: "plain", board: { lighting: false, pointing: false }, mode: "draft" });
    await page.wait(50);
    for (const hidden of [termFor("device.followCable", "technical"), "Split link latency"]) expect(page.shows(hidden)).toBe(false);
  });

  it("refreshes live maintenance mode and split link on click", async () => {
    const page = await mountWorkbench(<DeviceMode />, {
      board: {
        ...glove80Board,
        splitTransport: { auto: true, forced: "Auto", cable_detected: false, wired_active: false },
      },
      mode: "draft",
    });
    await page.until(() => page.shows("Bluetooth · auto"), "initial split link shown");
    expect(page.shows("unlocked")).toBe(true);

    vi.spyOn(page.bench.session.device, "maintenanceMode").mockResolvedValue({ enabled: false, default_enabled: true });
    vi.spyOn(page.bench.session.device, "splitTransport").mockResolvedValue({
      auto: true,
      forced: "Wired",
      cable_detected: true,
      wired_active: true,
    });
    await page.click(page.button("Refresh"));
    await page.until(() => page.shows("locked · default unlocked"), "refreshed maintenance mode shown");
    expect(page.shows("wired · forced wired")).toBe(true);
  });
});

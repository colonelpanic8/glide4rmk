import { describe, expect, it } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { renderOnBoard } from "../../test/workbench";
import { DetailsSection } from "../properties/DetailsSection";
import { DeviceMode } from "./DeviceMode";

describe("the Device screen and Details offer what the capabilities say", () => {
  it("shows a Glove80's lights, halves and Bluetooth", async () => {
    const device = await renderOnBoard(glove80Board, <DeviceMode />);
    for (const shown of ["LEDs", ">RGB lighting<", "split · 1p", "BLE · ", "central half"]) expect(device).toContain(shown);
    const details = await renderOnBoard(glove80Board, <DetailsSection />);
    for (const shown of ["Halves", "BLE profiles"]) expect(details).toContain(shown);
  });

  it("shows a board without RGB, Bluetooth or a split without them, and without an empty row", async () => {
    const device = await renderOnBoard(plain36Board, <DeviceMode />);
    for (const hidden of ["LEDs", ">RGB lighting<", "split · ", "BLE · ", "central half", "Split link latency", "—</"]) expect(device).not.toContain(hidden);
    const details = await renderOnBoard(plain36Board, <DetailsSection />);
    for (const hidden of ["Halves", "BLE profiles"]) expect(details).not.toContain(hidden);
    expect(details).toContain("Layers");
  });

  it("gives the lighting report for the firmware team, on every board", async () => {
    const report = (html: string) => /data-lighting-report[^>]*>([^<]*)</.exec(html)?.[1];
    expect(report(await renderOnBoard(glove80Board, <DeviceMode />))).toMatch(/^GLIDE4RMK lighting: board Glove80 \(glove80\);.*scene cells \d+ stored of 160/);
    expect(report(await renderOnBoard(plain36Board, <DeviceMode />))).toContain("effects none; scene cells none");
  });

  it("shows live maintenance mode and an automatic split link, and hides split link when not automatic", async () => {
    const nonAuto = await renderOnBoard(glove80Board, <DeviceMode />);
    expect(nonAuto).toContain("Maintenance");
    expect(nonAuto).toContain("unlocked");
    expect(nonAuto).not.toContain("Split link<");

    const autoSplit = await renderOnBoard(
      {
        ...glove80Board,
        maintenanceMode: { enabled: false, default_enabled: true },
        splitTransport: { auto: true, forced: "Auto", cable_detected: true, wired_active: true },
      },
      <DeviceMode />,
    );
    expect(autoSplit).toContain("locked · default unlocked");
    expect(autoSplit).toContain("Split link");
    expect(autoSplit).toContain("wired · auto");
  });
});

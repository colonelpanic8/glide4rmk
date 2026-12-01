import { describe, expect, it } from "vitest";
import { findLiveWrites, isLiveWriteChecked, LIVE_WRITE_WHY } from "./live-writes";
import { readSourcesUnder } from "./sources";

describe("the io writes only through the write path (todo 2)", () => {
  it("applies to the io's parts, not their tests or the rest of the workbench", () => {
    expect(isLiveWriteChecked("src/workbench/io-keys.ts")).toBe(true);
    expect(isLiveWriteChecked("src/workbench/io-keys.test.ts")).toBe(false);
    expect(isLiveWriteChecked("src/workbench/draft/send.ts")).toBe(false);
    expect(isLiveWriteChecked("src/sync/write.ts")).toBe(false);
  });

  it("finds a session write, however deep, and leaves reads and try-out lights alone", () => {
    const found = findLiveWrites({
      "src/workbench/io-keys.ts": "session.keymap.setKey(0, 0, 0, a); session.keymap.getEncoder(1, 0);",
      "src/workbench/io-lighting.ts": "await session.lighting.conditionalScenes.replace(cells); session.lighting.state();",
      "src/workbench/io-try-out.ts": "session.lighting.replaceOverlay(cells); session.lighting.clearOverlay(); session.lighting.setState(s);",
    });
    expect(found.map((one) => `${one.from} ${one.to}`)).toEqual([
      "src/workbench/io-keys.ts session.keymap.setKey",
      "src/workbench/io-lighting.ts session.lighting.conditionalScenes.replace",
      "src/workbench/io-try-out.ts session.lighting.setState",
    ]);
  });

  it("lets the device part write device settings and nothing else, and no other part write them (ADR 0056)", () => {
    const found = findLiveWrites({
      "src/workbench/io-device.ts": "session.device.switchBleProfile(1); session.device.setAutoSwitchTransport(true); session.keymap.setKey(0, 0, 0, a);",
      "src/workbench/io-settings.ts": "session.device.setSplitCentralLatency(policy);",
    });
    expect(found.map((one) => `${one.from} ${one.to}`)).toEqual([
      "src/workbench/io-device.ts session.keymap.setKey",
      "src/workbench/io-settings.ts session.device.setSplitCentralLatency",
    ]);
  });

  it("finds none in the tree", () => {
    const found = findLiveWrites(readSourcesUnder("src/workbench"));
    expect(found, `${LIVE_WRITE_WHY}\n${found.map((one) => `${one.from}: ${one.to}`).join("\n")}`).toEqual([]);
  });
});

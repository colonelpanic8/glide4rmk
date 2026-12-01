import { describe, expect, it } from "vitest";
import "../../test/wasm";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { renderInWorkbench } from "../../test/workbench";
import { initialWorkbenchState } from "../../workbench";
import { openBundle } from "../../workbench/open";
import { DetailsSection } from "../properties/DetailsSection";
import { DeviceMode } from "./DeviceMode";

async function draw(board: BoardSpec, node: React.ReactNode) {
  const session = await mockProvider(board).connect();
  try {
    const bundle = await openBundle(session);
    return renderInWorkbench(node, { bundle, state: initialWorkbenchState(bundle) }, { workspaceName: "layout", migrationTarget: null });
  } finally {
    await session.close();
  }
}

describe("the Device screen and Details offer what the capabilities say", () => {
  it("shows a Glove80's lights, halves and Bluetooth", async () => {
    const device = await draw(glove80Board, <DeviceMode />);
    for (const shown of ["LEDs", ">lighting<", "split · 1p", "BLE · ", "central half"]) expect(device).toContain(shown);
    const details = await draw(glove80Board, <DetailsSection />);
    for (const shown of ["Halves", "BLE profiles"]) expect(details).toContain(shown);
  });

  it("shows a board without RGB, Bluetooth or a split without them, and without an empty row", async () => {
    const device = await draw(plain36Board, <DeviceMode />);
    for (const hidden of ["LEDs", ">lighting<", "split · ", "BLE · ", "central half", "Split link latency", "—</"]) expect(device).not.toContain(hidden);
    const details = await draw(plain36Board, <DetailsSection />);
    for (const hidden of ["Halves", "BLE profiles"]) expect(details).not.toContain(hidden);
    expect(details).toContain("Layers");
  });
});

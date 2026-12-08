// @vitest-environment happy-dom
// The Layer lights tab (ADR 0068): one layer's lights cleared after asking,
// copied to another layer, and "Edit on the keys" opening the Keymap on that
// layer, on the simulated Glove80, the Go60 and the plain Glove80 file; the
// message says where each change went.

import { describe, expect, it } from "vitest";
import type { LightingEffect } from "../../model/lighting-types";
import { memorySession, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { offlineBoard } from "../../session/offline/board";
import { mountWorkbench, type Mounted, type MountOptions } from "../../test/mount";
import { MessageHost } from "../messages/MessageHost";
import { getMessages } from "../messages/store";
import { openProperties, usePropertiesTab } from "./store";
import { LayerLightsSection } from "./LayerLightsSection";
import { layerName } from "../../model/layer-names";
import { layerMetadataOf } from "../../model/wanted";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const go60 = offlineBoard("go60");
const BOARDS: Array<[string, BoardSpec, number]> = [
  ["Glove80", glove80Board, 34],
  ["Go60", go60, go60.topology!.leds[0].id],
];

const action = (page: Mounted, layer: number, name: "clear" | "copy") =>
  page.page.querySelector(`[data-layer-lights="${layer}"] button[data-action="${name}"]`);
/** The Copy to… menu's entry for a layer. */
const menuItem = (page: Mounted, layer: number) =>
  [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((one) => one.firstChild?.textContent === layerName(layerMetadataOf(page.state()), layer))!;
const lastToast = () => getMessages().toasts.at(-1)?.text;
const cellsOn = (page: Mounted, layer: number) => page.state().want.scenes.filter((cell) => cell.layer === layer);

let tab: string | null = null;
function TabProbe() {
  tab = usePropertiesTab();
  return null;
}

async function open(where: MountOptions) {
  return mountWorkbench(
    <>
      <LayerLightsSection />
      <MessageHost />
      <TabProbe />
    </>,
    where,
  );
}

/** Lights `led` on `layer`, and only that, after clearing every layer. */
async function lightOnly(page: Mounted, layer: number, led: number) {
  await page.run(() => page.bench.io.apply("clear_scene_cells", {}));
  await page.run(() => page.bench.io.apply("set_layer_lights", { layer, cells: [{ led, effect: red }] }));
  await page.until(() => action(page, layer, "clear") !== null, "the layer's lights listed");
}

describe.each(BOARDS)("Layer lights on the %s", (_, board, led) => {
  it("clears one layer after asking, on the keyboard, and leaves the others", async () => {
    const page = await open({ board: memorySession(board, "mock"), mode: "live" });
    await lightOnly(page, 0, led);
    await page.run(() => page.bench.io.apply("set_layer_lights", { layer: 1, cells: [{ led, effect: red }] }));
    await page.click(action(page, 0, "clear")!);
    await page.click(page.button("Clear lights"));
    await page.until(() => cellsOn(page, 0).length === 0, "layer 0's cells gone");
    expect(cellsOn(page, 1)).toHaveLength(1);
    const stored = await page.bench.session.lighting.scenes.readScenes();
    expect(stored.map((cell) => cell.layer)).toEqual([1]);
    expect(action(page, 0, "clear")).toBeNull();
    expect(lastToast()).toMatch(/cleared on the keyboard$/);
  });

  it("copies a layer's lights to another, asking before it replaces any", async () => {
    const page = await open({ board: memorySession(board, "mock"), mode: "draft" });
    await lightOnly(page, 0, led);
    await page.click(action(page, 0, "copy")!);
    await page.click(menuItem(page, 1));
    await page.until(() => cellsOn(page, 1).length === 1, "layer 1 lit");
    expect(cellsOn(page, 1)[0].led_id).toBe(led);
    expect(lastToast()).toMatch(/copied to .* in the draft: press Send$/);

    // Layer 1 now has a light: copying onto it asks first; Cancel keeps it.
    await page.run(() => page.bench.io.apply("set_layer_lights", { layer: 0, cells: [] }));
    await page.run(() => page.bench.io.apply("set_layer_lights", { layer: 2, cells: [{ led, effect: red }, { led: led + 1, effect: red }] }));
    await page.until(() => action(page, 2, "copy") !== null, "layer 2 listed");
    await page.click(action(page, 2, "copy")!);
    await page.click(menuItem(page, 1));
    await page.click(page.button("Cancel"));
    expect(cellsOn(page, 1)).toHaveLength(1);
  });

  it("opens the Keymap on that layer from Edit on the keys", async () => {
    const page = await open({ board: memorySession(board, "mock"), mode: "draft" });
    await page.run(() => openProperties("layers"));
    await page.click(page.page.querySelector('[data-layer-lights="2"] button')!);
    expect(page.state().uiLayer).toBe(2);
    expect(page.state().mode).toBe("keymap");
    expect(tab).toBeNull();
  });
});

describe("Layer lights in a file", () => {
  it("clears a layer of the plain Glove80 file, in the layout", async () => {
    const page = await open({ fixture: "plain", mode: "draft" });
    await lightOnly(page, 1, 34);
    await page.click(action(page, 1, "clear")!);
    await page.click(page.button("Clear lights"));
    await page.until(() => cellsOn(page, 1).length === 0, "the cells gone");
    expect(lastToast()).toMatch(/cleared in the layout$/);
  });
});

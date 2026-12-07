// @vitest-environment happy-dom
// A combo's layers in Focus Mode, clicked: one combo on the layers chosen
// (RMK's layer mask), and a combo kept once per layer stored once.

import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction } from "../../model/action-types";
import { EVERY_LAYER, comboLayers, layerMask } from "../../model/combos";
import { emptyCombo } from "../../model/slots";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { ComboEditor } from "./ComboEditor";
import { useComboFocus } from "./useComboFocus";

const ESC = { Single: { Key: { Hid: "Escape" } } } as KeyAction;
const on = (layer: number | undefined): ComboDefinition => ({
  Positions: { positions: [{ row: 1, col: 0 }, { row: 1, col: 1 }], output: ESC, layers: layerMask(layer) },
});

function Focus() {
  const focus = useComboFocus();
  return focus ? <ComboEditor focus={focus} size={300} /> : null;
}

async function open(combos: ComboDefinition[], index: number): Promise<Mounted> {
  const page = await mountWorkbench(<Focus />, { board: { ...glove80Board, seedCombos: combos }, mode: "draft" });
  await page.dispatch({ type: "select", selection: { type: "combo", index } });
  return page;
}

const chip = (page: Mounted, layer: number) => page.page.querySelectorAll('[data-testid="combo-layers"] button')[layer];

describe("a combo's layers", () => {
  it("leaves one layer out of a combo on every layer, and ticking it again is every layer", async () => {
    const page = await open([on(undefined)], 0);
    await page.click(chip(page, 2));
    const layers = page.state().want.combos[0];
    const count = page.bench.bundle.caps.num_layers;
    expect(comboLayers(layers)).toEqual(Array.from({ length: count }, (_, n) => n).filter((n) => n !== 2));
    expect(chip(page, 2).getAttribute("aria-pressed")).toBe("false");
    await page.click(chip(page, 2));
    expect(comboLayers(page.state().want.combos[0])).toBeUndefined();
  });

  it("stores a combo kept once per layer once, on all its layers, at its first change", async () => {
    const page = await open([on(0), on(1), emptyCombo(), on(3)], 1);
    await page.click(chip(page, 1));
    const [first, own, , last] = page.state().want.combos;
    expect(comboLayers(own)).toEqual([0, 3]);
    expect(first).toEqual(emptyCombo());
    expect(last).toEqual(emptyCombo());
  });

  it("goes back to the layer in view when Every layer is turned off", async () => {
    const page = await open([on(undefined)], 0);
    await page.dispatch({ type: "uiLayer", layer: 1 });
    await page.click(page.page.querySelector('[data-testid="combo-layers"] input')!);
    expect(page.state().want.combos[0]).toMatchObject({ Positions: { layers: layerMask(1) } });
    await page.click(page.page.querySelector('[data-testid="combo-layers"] input')!);
    expect(page.state().want.combos[0]).toMatchObject({ Positions: { layers: EVERY_LAYER } });
  });
});

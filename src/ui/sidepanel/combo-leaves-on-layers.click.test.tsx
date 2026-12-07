// @vitest-environment happy-dom
// In Focus Mode, pressing Layers in the side panel leaves the combo, as Done
// does: the selection is cleared and the canvas shows the layer again.

import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction } from "../../model/action-types";
import { layerMask } from "../../model/combos";
import { emptyCombo } from "../../model/slots";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench } from "../../test/mount";
import { VOICES, speak } from "../../test/voices";
import { SidePanel } from "./SidePanel";

const ESC = { Single: { Key: { Hid: "Escape" } } } as KeyAction;
const combo: ComboDefinition = { Positions: { positions: [{ row: 1, col: 0 }, { row: 1, col: 1 }], output: ESC, layers: layerMask(undefined) } };

const listButton = (page: Awaited<ReturnType<typeof mountWorkbench>>, name: RegExp) =>
  [...page.page.querySelectorAll<HTMLElement>("aside button[aria-pressed]")].find((one) => name.test(one.textContent ?? ""))!;

describe("Layers, with a combo open in Focus Mode", () => {
  for (const voice of VOICES) {
    it(`leaves the combo and shows the layer again (${voice})`, async () => {
      speak(voice);
      const page = await mountWorkbench(<SidePanel />, { board: { ...glove80Board, seedCombos: [combo] }, mode: "draft" });
      await page.click(listButton(page, /combo/i));
      await page.dispatch({ type: "select", selection: { type: "combo", index: 0 } });
      await page.click(listButton(page, /^Layers$/));
      expect(page.state().selection).toBeNull();
      expect(page.state().want.combos[0]).toEqual(combo);
      expect(listButton(page, /^Layers$/).getAttribute("aria-pressed")).toBe("true");
    });
  }

  it("removes a combo left without keys, as Done does", async () => {
    const empty: ComboDefinition = { Positions: { positions: [], output: ESC, layers: layerMask(undefined) } };
    const page = await mountWorkbench(<SidePanel />, { board: { ...glove80Board, seedCombos: [empty] }, mode: "draft" });
    await page.dispatch({ type: "select", selection: { type: "combo", index: 0 } });
    await page.click(listButton(page, /^Layers$/));
    expect(page.state().selection).toBeNull();
    expect(page.state().want.combos[0]).toEqual(emptyCombo());
  });

  it("leaves a key selection alone", async () => {
    const page = await mountWorkbench(<SidePanel />, { board: glove80Board, mode: "draft" });
    await page.dispatch({ type: "select", selection: { type: "key", row: 1, col: 1 } });
    await page.click(listButton(page, /^Layers$/));
    expect(page.state().selection).toEqual({ type: "key", row: 1, col: 1 });
  });
});

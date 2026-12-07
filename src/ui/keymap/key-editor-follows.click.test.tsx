// @vitest-environment happy-dom
// The key editor follows the selection, as in GLIDE (pickCurrent.ts): a key
// clicked, walked to with the arrows or shown on another layer opens the tab its
// value belongs to, with that value's tile bordered. On TailorKey's base layer:
// Q is a letter, MO(7) a layer key, A a home-row mod (tap A, hold Gui).

import { describe, expect, it } from "vitest";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { VOICES, speak } from "../../test/voices";
import { KeyEditor } from "./KeyEditor";
import { KeymapCenter } from "./KeymapCenter";

const Keymap = () => (
  <>
    <KeymapCenter />
    <KeyEditor />
  </>
);

const Q = [2, 1] as const;
const LAYER_KEY = [2, 6] as const;
const HOME_ROW_A = [3, 1] as const;

async function onTailorKey(): Promise<Mounted> {
  const page = await mountWorkbench(<Keymap />, { fixture: "tailorkey", mode: "draft" });
  await page.dispatch({ type: "uiLayer", layer: 0 });
  return page;
}

const openTab = (page: Mounted) => page.page.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? "";
/** The picker's bordered tiles (the slot list marks its active slot the same way). */
const pressed = (page: Mounted) => [...page.page.querySelectorAll('[data-tile][aria-pressed="true"]')].map((one) => one.getAttribute("data-tile"));
const click = (page: Mounted, [row, col]: readonly [number, number]) => page.click(page.canvasKey(row, col));

describe("the key editor follows the selected key", () => {
  for (const voice of VOICES) {
    it(`opens Pick Key on a letter, with its tile bordered and scrolled to (${voice})`, async () => {
      speak(voice);
      const page = await onTailorKey();
      await click(page, Q);
      expect(openTab(page)).toContain("Pick Key");
      expect(pressed(page)).toContain("char:Q");
      expect(page.page.querySelector('[data-tile="char:Q"]')?.className).toContain("border-select");
    });
  }

  it("opens Switch Layer on a layer key, on its way of switching and its layer", async () => {
    const page = await onTailorKey();
    await click(page, LAYER_KEY);
    expect(openTab(page)).toContain("Switch Layer");
    const layers = [...page.page.querySelectorAll('button[aria-pressed="true"]')].map((one) => one.textContent);
    expect(layers).toContain("7Lower");
    expect(page.shows("LayerOn: the layer is active while the key is held")).toBe(true);
  });

  it("shows a hold-tap key's tap, then its hold when On Hold is picked", async () => {
    const page = await onTailorKey();
    await click(page, LAYER_KEY);
    await click(page, HOME_ROW_A);
    expect(openTab(page)).toContain("Pick Key");
    expect(pressed(page)).toContain("char:A");
    await page.click(page.button("On Hold"));
    expect(pressed(page)).not.toContain("char:A");
    expect(pressed(page)).toContain("key:LGui");
  });

  it("moves with the arrow keys, and with the layer shown", async () => {
    const page = await onTailorKey();
    await click(page, Q);
    await page.key("ArrowRight", {}, document.body);
    expect(page.state().selection).toMatchObject({ row: 2, col: 2 });
    expect(pressed(page)).toContain("char:W");
    await page.key("ArrowDown", {}, document.body);
    expect(page.state().selection).toMatchObject({ row: 3, col: 2 });
    expect(pressed(page)).toContain("char:S");
    await click(page, LAYER_KEY);
    await page.dispatch({ type: "uiLayer", layer: 1 });
    expect(openTab(page)).not.toContain("Switch Layer");
  });

  it("does not move the tab when a pick changes the value", async () => {
    const page = await onTailorKey();
    await click(page, Q);
    await page.click(page.page.querySelector('[data-tile="char:W"]')!);
    expect(openTab(page)).toContain("Pick Key");
    expect(pressed(page)).toContain("char:W");
  });
});

describe("the modifier chips on the selected key", () => {
  it("add or remove a modifier on it, as GLIDE's do", async () => {
    const page = await onTailorKey();
    await click(page, Q);
    const ctrl = [...page.page.querySelectorAll<HTMLElement>("button[aria-pressed]")].find((one) => one.title === "Add Ctrl")!;
    await page.click(ctrl);
    expect(page.state().want.layers[0][2 * 14 + 1]).toEqual({ Single: { KeyWithModifier: ["Q", { left_ctrl: true, left_shift: false, left_alt: false, left_gui: false, right_ctrl: false, right_shift: false, right_alt: false, right_gui: false }] } });
    expect(pressed(page)).toContain("char:Q");
    await page.click([...page.page.querySelectorAll<HTMLElement>("button[aria-pressed]")].find((one) => one.title === "Remove Ctrl")!);
    expect(page.state().want.layers[0][2 * 14 + 1]).toEqual({ Single: { Key: { Hid: "Q" } } });
  });
});

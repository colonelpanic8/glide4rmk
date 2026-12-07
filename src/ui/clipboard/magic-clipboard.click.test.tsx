// @vitest-environment happy-dom
// The Magic Clipboard on TailorKey for layers and combos, as in GLIDE: Copy in
// a row's menu or Ctrl/⌘ C in the list puts it on the clipboard bar, Paste in
// the menu, under the list or Ctrl/⌘ V in the list pastes it as one Undo step,
// a group is picked with Ctrl/⌘-click, a Paste for another kind is greyed
// saying where it goes, and Duplicate is gone.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comboIsEmpty, comboShape } from "../../model/combos";
import { mountWorkbench, isDisabled, type Mounted } from "../../test/mount";
import { speak, VOICES } from "../../test/voices";
import { BehaviorLibrary } from "../behaviors/BehaviorLibrary";
import { KeymapCenter } from "../keymap/KeymapCenter";
import { getMessages, resetMessages } from "../messages/store";
import { SidePanel } from "../sidepanel/SidePanel";
import { glove80Board } from "../../session/mock/glove80";
import { termFor, type Wording } from "../terms";
import { layerMetadataOf } from "../../model/wanted";

let clipboard = "";
beforeEach(() => {
  clipboard = "";
  resetMessages();
  vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text: string) => {
    clipboard = text;
  });
  vi.spyOn(navigator.clipboard, "readText").mockImplementation(async () => clipboard);
});
afterEach(() => vi.restoreAllMocks());

const bar = () => document.querySelector("[data-testid=clip-bar]");
const chip = () => document.querySelector("[data-testid=clip-chip]");
const names = (page: Mounted) => (layerMetadataOf(page.state()) ?? []).filter((slot) => slot.occupied).map((slot) => slot.name);
const usedCombos = (page: Mounted) => page.state().want.combos.filter((combo) => !comboIsEmpty(combo)).length;
const toasts = () => getMessages().toasts.map((toast) => toast.text);
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>("[role=menu] button, [role=menuitem]")].find((one) => one.textContent?.trim() === label);

/** TailorKey uses all nine of its layers: layers are pasted on the simulated Glove80 with its fourth slot left vacant. */
async function mounted(voice: Wording = "technical", on: "tailorkey" | "simulated" = "tailorkey") {
  speak(voice);
  const screens = (
    <>
      <SidePanel />
      <KeymapCenter />
    </>
  );
  if (on === "tailorkey") return mountWorkbench(screens, { fixture: "tailorkey", mode: "draft" });
  return mountWorkbench(screens, { board: { ...glove80Board, layerNames: glove80Board.layerNames?.slice(0, 2) }, mode: "draft" });
}

async function openMenu(page: Mounted, label: string) {
  await page.click(page.button(label));
  await page.until(() => document.querySelector("[role=menu]") !== null, "the row menu");
}

describe("copying and pasting layers", () => {
  for (const voice of VOICES) {
    it(`copies a layer from its menu and pastes it under the list as a new layer, one Undo step, in the ${voice} voice`, async () => {
      const page = await mounted(voice, "simulated");
      const before = names(page);
      const [first] = before;
      await openMenu(page, `Layer actions for ${first}`);
      expect(menuItem("Duplicate")).toBeUndefined();
      await page.click(menuItem(termFor("clip.copyLayer", voice))!);
      await page.until(() => bar() !== null, "the bar");
      expect(page.shows(termFor("clip.layerOne", voice))).toBe(true);
      expect(clipboard).toContain("glide4rmk/layers");

      await page.click(page.button(termFor("clip.pasteLayerOne", voice), 1));
      await page.until(() => names(page).length === before.length + 1, "the pasted layer");
      expect(names(page).at(-1)).toBe(`${first} 2`);
      expect(page.state().want.layers[before.length]).toEqual(page.state().want.layers[0]);
      expect(chip()).not.toBeNull();
      expect(toasts()[0]).toMatch(new RegExp(`^Pasted 1 layer \\(${first} 2\\)\\.`));

      expect(await page.bench.io.travel("undo")).toEqual({ ok: true });
      expect(names(page)).toEqual(before);
    });
  }

  it("refuses a layer where every layer is in use, saying so", async () => {
    const page = await mounted();
    await openMenu(page, `Layer actions for ${names(page)[1]}`);
    await page.click(menuItem(termFor("clip.copyLayer", "technical"))!);
    await page.click(page.button(termFor("clip.pasteLayerOne", "technical"), 1));
    await page.until(() => toasts().length > 0, "the refusal");
    expect(toasts()[0]).toBe("This keyboard has 9 layers in use; adding 1 would go over its 9. Delete a layer first, or copy fewer.");
    expect(names(page)).toHaveLength(9);
  });

  it("copies a group picked with Ctrl-click and pastes it with Ctrl V in the list", async () => {
    const page = await mounted("technical", "simulated");
    const before = names(page);
    const rows = [...document.querySelectorAll<HTMLElement>("[data-row] > button")].filter((one) => !one.getAttribute("aria-label"));
    await page.click(rows[0], { ctrl: true });
    await page.click(rows[1], { ctrl: true });
    expect(page.shows(termFor("clip.picked", "technical", { what: "2 layers" }))).toBe(true);
    await page.key("c", { ctrl: true }, rows[1]);
    await page.until(() => clipboard.includes("glide4rmk/layers"), "the copy");
    expect(page.shows(termFor("clip.barCopied", "technical"))).toBe(true);
    await page.key("v", { ctrl: true }, rows[1]);
    await page.until(() => names(page).length === before.length + 2, "the pasted layers");
    expect(names(page).slice(-2)).toEqual([`${before[0]} 2`, `${before[1]} 2`]);
    // The canvas did not take the keys: no keys were copied or pasted.
    expect(page.state().selection?.type === "key").toBe(false);
  });

  it("says where layers go when Ctrl V is pressed on a key, and the key menu greys its Paste", async () => {
    const page = await mounted();
    await openMenu(page, `Layer actions for ${names(page)[1]}`);
    await page.click(menuItem(termFor("clip.copyLayer", "technical"))!);
    await page.click(page.canvasKey(3, 1));
    await page.key("v", { ctrl: true }, document.body);
    await page.until(() => page.shows("The clipboard holds 1 layer: paste it under the layer list"), "the message");
  });

  it("greys a layer's Paste while the clipboard holds keys, saying where they go", async () => {
    const page = await mounted();
    await page.click(page.canvasKey(3, 1));
    await page.key("c", { ctrl: true }, document.body);
    await page.until(() => bar() !== null, "the bar");
    await openMenu(page, `Layer actions for ${names(page)[0]}`);
    const paste = menuItem(termFor("clip.pasteLayerOne", "technical"))!;
    expect(isDisabled(paste)).toBe(true);
    expect(paste.getAttribute("title")).toBe("The clipboard holds 1 binding: paste it with a key selected");
  });
});

describe("copying and pasting combos", () => {
  it("copies a combo from its menu; pasted into its own keyboard it is a copy opened in the editor", async () => {
    const page = await mounted();
    await page.click(page.button("Combos"));
    const before = usedCombos(page);
    const label = document.querySelector("[data-testid=combo-row]")?.textContent?.match(/C\d+/)?.[0] ?? "C0";
    await openMenu(page, `Actions for combo ${label}`);
    await page.click(menuItem(termFor("clip.copyCombo", "technical"))!);
    await page.until(() => bar() !== null, "the bar");
    expect(page.shows(termFor("clip.comboOne", "technical"))).toBe(true);

    await page.click(page.button(termFor("clip.pasteComboOne", "technical"), 1));
    await page.until(() => usedCombos(page) === before + 1, "the pasted combo");
    const selection = page.state().selection;
    expect(selection?.type).toBe("combo");
    // A copy with the same keys and action, for other keys to be picked in the editor.
    const pasted = page.state().want.combos[selection?.type === "combo" ? selection.index : -1];
    expect(comboShape(pasted)).toBe(comboShape(page.state().want.combos[Number(label.slice(1))]));
    expect(await page.bench.io.travel("undo")).toEqual({ ok: true });
    expect(usedCombos(page)).toBe(before);
  });

  it("refuses several combos at once into their own keyboard", async () => {
    const page = await mounted();
    await page.click(page.button("Combos"));
    const cards = [...document.querySelectorAll<HTMLElement>("[data-testid=combo-row] button[aria-current], [data-testid=combo-row] > div > button:first-child")];
    await page.click(cards[0], { ctrl: true });
    await page.click(cards[1], { ctrl: true });
    await page.key("c", { ctrl: true }, cards[1]);
    await page.until(() => clipboard.includes("glide4rmk/combos"), "the copy");
    await page.key("v", { ctrl: true }, cards[1]);
    await page.until(() => toasts().some((text) => text.startsWith("Paste combos one at a time")), "the refusal");
  });
});

describe("copying and pasting behaviors", () => {
  const filled = (page: Mounted) => page.state().want.morse.filter((one) => one.actions.length > 0).length;
  const rowNames = () => [...document.querySelectorAll<HTMLElement>("[data-clip-list] button[aria-pressed], [data-clip-list] .group button:first-child")].map((one) => one.textContent ?? "");

  async function library() {
    speak("technical");
    return mountWorkbench(
      <>
        <BehaviorLibrary kinds={["morse"]} />
        <KeymapCenter />
      </>,
      { fixture: "tailorkey", mode: "draft" },
    );
  }

  it("copies one from its menu and pastes a copy as one Undo step; Duplicate is gone", async () => {
    const page = await library();
    const before = filled(page);
    const [name] = rowNames();
    await openMenu(page, `Actions for ${name}`);
    expect(menuItem("Duplicate")).toBeUndefined();
    await page.click(menuItem(termFor("clip.copyBehavior", "technical"))!);
    await page.until(() => bar() !== null, "the bar");
    expect(page.shows(termFor("clip.behaviorOne", "technical"))).toBe(true);
    await page.click(page.button(termFor("clip.pasteBehaviorOne", "technical")));
    await page.until(() => filled(page) === before + 1, "the pasted behavior");
    expect(chip()).not.toBeNull();
    expect(await page.bench.io.travel("undo")).toEqual({ ok: true });
    expect(filled(page)).toBe(before);
  });

  it("copies a group picked with Ctrl-click with Ctrl C, and pastes it with Ctrl V in the list", async () => {
    const page = await library();
    const before = filled(page);
    const rows = [...document.querySelectorAll<HTMLElement>("[data-clip-list] .group button:first-child")];
    await page.click(rows[0], { ctrl: true });
    await page.click(rows[1], { ctrl: true });
    expect(page.shows(termFor("clip.picked", "technical", { what: "2 behaviors" }))).toBe(true);
    await page.key("c", { ctrl: true }, rows[1]);
    await page.until(() => clipboard.includes("rynkbench.behaviors"), "the copy");
    await page.key("v", { ctrl: true }, rows[1]);
    await page.until(() => filled(page) === before + 2, "the pasted behaviors");
  });
});

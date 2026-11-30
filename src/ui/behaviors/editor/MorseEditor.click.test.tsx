// @vitest-environment happy-dom
// The tap pattern editor's picker opens on the action being edited: its tab,
// with its tile, modifiers or layer bordered; each pattern card shows its
// action as a key face.

import { describe, expect, it } from "vitest";
import type { Action, Morse } from "../../../model/action-types";
import { emptyMorse, noModifiers } from "../../../model/slots";
import { glove80Board } from "../../../session/mock/glove80";
import { mountWorkbench, type Mounted } from "../../../test/mount";
import { VOICES, speak } from "../../../test/voices";
import { MorseEditor } from "./MorseEditor";

const key = (hid: string) => ({ Key: { Hid: hid } }) as Action;
// Tap: F4. Tap tap: layer 2 while held. Hold: Ctrl held.
const morse: Morse = {
  ...emptyMorse(),
  actions: [
    [2, key("F4")],
    [4, { LayerOn: 2 }],
    [3, { Modifier: { ...noModifiers(), left_ctrl: true } } as Action],
  ],
} as Morse;

async function open(): Promise<Mounted> {
  return mountWorkbench(<MorseEditor focus={0} onClose={() => {}} />, { board: { ...glove80Board, seedMorse: [morse] }, mode: "draft" });
}

const cards = (page: Mounted) => [...page.page.querySelectorAll<HTMLElement>("[role=dialog] .group > button:first-child")];
const tab = (page: Mounted, name: string) => [...page.page.querySelectorAll<HTMLElement>("[role=dialog] button")].find((one) => one.textContent === name)!;
const marked = (page: Mounted) => [...page.page.querySelectorAll<HTMLElement>('[role=dialog] [aria-pressed="true"], [role=dialog] button.border-select')];

describe("the tap pattern editor's picker", () => {
  for (const voice of VOICES) {
    it(`opens on a key's tile in Keys (${voice})`, async () => {
      speak(voice);
      const page = await open();
      await page.click(cards(page)[1]);
      expect(tab(page, "keys").className).toContain("bg-raised");
      expect(page.page.querySelector('[data-tile="key:F4"]')?.getAttribute("aria-pressed")).toBe("true");
    });
  }

  it("opens on a layer switch in Layers, with its way and its layer bordered", async () => {
    const page = await open();
    await page.click(cards(page)[2]);
    expect(tab(page, "layers").className).toContain("bg-raised");
    expect(marked(page).map((one) => one.textContent)).toContain("L2");
  });

  it("opens on a held modifier in Mods, with it on", async () => {
    const page = await open();
    await page.click(cards(page)[3]);
    expect(tab(page, "mods").className).toContain("bg-raised");
    expect(page.page.querySelectorAll('[role=dialog] [aria-pressed="true"]').length).toBeGreaterThan(0);
  });

  it("draws each pattern's action as a key face on its card", async () => {
    const page = await open();
    expect(cards(page)[1].querySelector(".bg-cap")).not.toBeNull();
    expect(cards(page)[1].textContent).toContain("F4");
  });
});

describe("a key with modifiers in the picker", () => {
  const withAlt: Morse = { ...emptyMorse(), actions: [[2, { KeyWithModifier: ["F4", { ...noModifiers(), left_alt: true }] } as Action]] } as Morse;
  const chip = (page: Mounted, word: string) => [...page.page.querySelectorAll<HTMLElement>("[role=dialog] button[aria-pressed]")].find((one) => one.title.startsWith(`${word}:`));

  it("borders the key and lights its modifier's chip", async () => {
    const page = await mountWorkbench(<MorseEditor focus={0} onClose={() => {}} />, { board: { ...glove80Board, seedMorse: [withAlt] }, mode: "draft" });
    await page.click(cards(page)[1]);
    expect(page.page.querySelector('[data-tile="key:F4"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(chip(page, "Alt")?.getAttribute("aria-pressed")).toBe("true");
    expect(chip(page, "Ctrl")?.getAttribute("aria-pressed")).toBe("false");
  });
});

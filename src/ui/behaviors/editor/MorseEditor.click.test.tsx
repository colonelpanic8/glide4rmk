// @vitest-environment happy-dom
// The tap pattern editor's picker (BehaviorPicker) is GLIDE's: what the pattern
// sends, then the modifier chips, the layers with how they switch, your
// behaviors and the keys, opening on the pattern's action, bordered.

import { describe, expect, it } from "vitest";
import type { Action, Morse } from "../../../model/action-types";
import { emptyMorse, noModifiers } from "../../../model/slots";
import { glove80Board } from "../../../session/mock/glove80";
import { mountWorkbench, type Mounted } from "../../../test/mount";
import { VOICES, speak } from "../../../test/voices";
import { MorseEditor } from "./MorseEditor";

const key = (hid: string) => ({ Key: { Hid: hid } }) as Action;
// Tap: F4. Tap tap: layer 2 while held. Hold: Ctrl held. Tap hold: Alt+F4.
const morse: Morse = {
  ...emptyMorse(),
  actions: [
    [2, key("F4")],
    [4, { LayerOn: 2 }],
    [3, { Modifier: { ...noModifiers(), left_ctrl: true } } as Action],
    [5, { KeyWithModifier: ["F4", { ...noModifiers(), left_alt: true }] } as Action],
  ],
} as Morse;

const open = (): Promise<Mounted> =>
  mountWorkbench(<MorseEditor focus={0} onClose={() => {}} />, { board: { ...glove80Board, seedMorse: [morse] }, mode: "draft" });

const cards = (page: Mounted) => [...page.page.querySelectorAll<HTMLElement>("[role=dialog] [data-card-id] > button:not([data-grip])")];
/** A pattern's card by its taps and holds, as it shows them (● tap, ▬ hold). */
const card = (page: Mounted, pattern: string) => cards(page).find((one) => one.textContent?.replace(/\s/g, "").includes(pattern))!;
const bordered = (page: Mounted) => [...page.page.querySelectorAll('[data-tile][aria-pressed="true"]')].map((one) => one.getAttribute("data-tile"));
const chip = (page: Mounted, word: string) => [...page.page.querySelectorAll<HTMLElement>("[role=dialog] button[aria-pressed]")].find((one) => one.title.endsWith(word) || one.title.startsWith(`${word}:`));
const value = (page: Mounted) => page.page.querySelector('[data-testid="behavior-value"]')?.textContent;
const action = (page: Mounted, at: number) => page.state().want.morse[0]?.actions[at]?.[1];

describe("the tap pattern editor's picker", () => {
  for (const voice of VOICES) {
    it(`says what the pattern sends and borders its key (${voice})`, async () => {
      speak(voice);
      const page = await open();
      await page.click(card(page, "F4●F4"));
      expect(value(page)).toBe("F4");
      expect(bordered(page)).toEqual(["key:F4"]);
    });
  }

  it("lists the layers with how they switch, on the pattern's way and layer", async () => {
    const page = await open();
    await page.click(card(page, "●●"));
    expect(page.page.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toMatch(/Momentary|While held/);
    expect(bordered(page)).toEqual(["layer:LayerOn:2"]);
  });

  it("borders the modifier key for a held modifier", async () => {
    const page = await open();
    await page.click(card(page, "Ctrl▬"));
    expect(bordered(page)).toEqual(["key:LCtrl"]);
  });

  it("lights a key's modifiers, and a chip adds or removes one on it", async () => {
    const page = await open();
    await page.click(card(page, "●▬"));
    expect(bordered(page)).toEqual(["key:F4"]);
    expect(chip(page, "Alt")?.getAttribute("aria-pressed")).toBe("true");
    expect(page.shows("Click a modifier to add or remove it on the current key.")).toBe(true);
    await page.click(chip(page, "Ctrl")!);
    await page.click(chip(page, "Alt")!);
    await page.click(page.button(/^(Apply|Add) to /));
    await page.until(() => JSON.stringify(action(page, 3)) === JSON.stringify({ KeyWithModifier: ["F4", { ...noModifiers(), left_ctrl: true }] }), "Ctrl+F4 applied");
  });
});

describe("your behaviors in the tap pattern picker", () => {
  it("lists your macros, not tap patterns (a pattern sends one action), and picks one", async () => {
    const page = await mountWorkbench(<MorseEditor focus={0} onClose={() => {}} />, { fixture: "tailorkey", mode: "draft" });
    await page.click(cards(page)[1]);
    expect(page.page.querySelector('[data-tile^="macro:"]')).not.toBeNull();
    expect(page.page.querySelector('[data-tile^="morse:"]')).toBeNull();
    await page.click(page.page.querySelector<HTMLElement>('[data-tile="macro:1"]')!);
    expect(page.page.querySelector('[data-tile="macro:1"]')?.getAttribute("aria-pressed")).toBe("true");
    await page.click(page.button(/^(Apply|Add) to /));
    await page.until(() => JSON.stringify(page.state().want.morse[0].actions[0][1]) === JSON.stringify({ TriggerMacro: 1 }), "the macro applied");
  });
});

describe("swapping two patterns' actions", () => {
  const grip = (page: Mounted, id: string) => page.page.querySelector<HTMLElement>(`[data-grip="${id}"]`)!;

  it("by dragging a card's grip onto another", async () => {
    const page = await open();
    expect(page.shows("Drag a card onto another to swap")).toBe(true);
    await page.drag(grip(page, "p0"), page.page.querySelector('[data-card-id="p1"]')!);
    await page.click(page.button(/^(Apply|Add) to /));
    await page.until(() => JSON.stringify(action(page, 0)) === JSON.stringify({ LayerOn: 2 }), "the swap applied");
    expect(action(page, 1)).toEqual(key("F4"));
  });

  it("by Alt + ↓ on a grip", async () => {
    const page = await open();
    await page.key("ArrowDown", { alt: true }, grip(page, "p2"));
    await page.click(page.button(/^(Apply|Add) to /));
    await page.until(() => JSON.stringify(action(page, 3)) === JSON.stringify({ Modifier: { ...noModifiers(), left_ctrl: true } }), "the swap applied");
  });
});

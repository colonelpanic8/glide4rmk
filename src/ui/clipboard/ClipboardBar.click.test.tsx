// @vitest-environment happy-dom
// The clipboard bar on TailorKey, as GLIDE's: a copy opens it with how many
// keys and a picture of them, Copied while the selection is what is on it,
// Paste greyed with nothing selected, the keys a paste would overwrite outlined
// while pointing at Paste, a paste closing it to a chip, Clear emptying it. The
// canvas pill no longer keeps the copy's message; a refusal stays there until
// the next copy or paste.

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serializeKeyClip } from "../../model/clip";
import { selectedKeys } from "../../model/key-selection";
import { copyKeys } from "../../operations";
import { offlineBoard } from "../../session/offline/board";
import { withTestWorkbench } from "../../test/harness";
import { isDisabled, mountWorkbench, type Mounted } from "../../test/mount";
import { speak, VOICES } from "../../test/voices";
import { getMessages, resetMessages } from "../messages/store";
import { termFor, type Wording } from "../terms";
import { KeymapCenter } from "../keymap/KeymapCenter";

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
const paste = () => document.querySelector<HTMLElement>("[data-testid=clip-paste]")!;
const lit = () => document.querySelectorAll('[data-testid=clip-shape] rect[fill="var(--color-accent-fill)"]').length;
const outlined = () => [...document.querySelectorAll("[data-paste-target]")].map((rect) => rect.getAttribute("data-paste-target")).sort();
const point = (on: boolean) =>
  act(() => {
    paste().dispatchEvent(new PointerEvent(on ? "pointerover" : "pointerout", { bubbles: true, relatedTarget: document.body }));
  });

async function copiedThree(voice: Wording = "technical"): Promise<Mounted> {
  speak(voice);
  const page = await mountWorkbench(<KeymapCenter />, { fixture: "tailorkey", mode: "draft" });
  await page.dispatch({ type: "uiLayer", layer: 0 });
  await page.click(page.canvasKey(3, 1));
  await page.click(page.canvasKey(3, 2), { ctrl: true });
  await page.click(page.canvasKey(4, 2), { ctrl: true });
  await page.key("c", { ctrl: true });
  await page.until(() => clipboard.includes("rynkbench/keys"), "the copy");
  return page;
}

describe("the clipboard bar", () => {
  for (const voice of VOICES) {
    it(`shows what a copy put on it, and Copied while the selection is it, in the ${voice} voice`, async () => {
      const page = await copiedThree(voice);
      expect(bar()).not.toBeNull();
      expect(page.shows(termFor("clip.many", voice, { count: 3 }))).toBe(true);
      expect(lit()).toBe(3);
      expect(page.shows(termFor("clip.barCopied", voice))).toBe(true);
      expect(page.shows(termFor("clip.barPasteMany", voice, { count: 3 }))).toBe(true);
      // The copy says nothing in the canvas pill: the bar shows it.
      expect(page.shows(termFor("clip.copied", voice, { count: 3, layer: "Base" }))).toBe(false);

      await page.click(page.canvasKey(1, 1));
      expect(page.shows(termFor("clip.barCopied", voice))).toBe(false);
      await page.click(page.button(termFor("clip.copyOne", voice)));
      await page.until(() => page.shows(termFor("clip.one", voice)), "the bar showing one key");
      expect(document.querySelector("[data-testid=clip-face]")).not.toBeNull();
      expect(page.shows(termFor("clip.barCopied", voice))).toBe(true);
    });
  }

  it("greys Paste with no key selected, saying why", async () => {
    const page = await copiedThree();
    await page.dispatch({ type: "select", selection: null });
    expect(isDisabled(paste())).toBe(true);
    expect(paste().getAttribute("title")).toBe(termFor("clip.pasteWhere", "technical"));
  });

  it("outlines the keys a paste would overwrite while pointing at Paste, and none when it would not land", async () => {
    const page = await copiedThree();
    await page.dispatch({ type: "uiLayer", layer: 3 });
    await page.click(page.canvasKey(1, 1));
    point(true);
    expect(outlined()).toEqual(["1,1", "1,2", "2,2"]);
    point(false);
    expect(outlined()).toEqual([]);

    await page.click(page.canvasKey(3, 13));
    point(true);
    expect(outlined()).toEqual([]);
  });

  it("closes to a chip on a paste, opens again on the chip, and Clear empties it", async () => {
    const page = await copiedThree();
    await page.dispatch({ type: "uiLayer", layer: 3 });
    await page.click(page.canvasKey(1, 1));
    point(true);
    await page.click(paste());
    await page.until(() => chip() !== null, "the chip");
    expect(bar()).toBeNull();
    expect(outlined()).toEqual([]);
    expect(page.shows(termFor("clip.chip", "technical", { what: termFor("clip.many", "technical", { count: 3 }) }))).toBe(true);
    expect(getMessages().toasts.map((toast) => toast.text)).toContain(termFor("clip.pasted", "technical", { count: 3, layer: "Gaming" }));

    await page.click(chip()!);
    expect(bar()).not.toBeNull();
    await page.click(page.button(termFor("clip.close", "technical")));
    expect(chip()).not.toBeNull();
    await page.click(page.button(termFor("clip.clear", "technical")));
    expect(chip()).toBeNull();
    expect(bar()).toBeNull();

    // The next copy opens the bar again.
    await page.key("c", { ctrl: true });
    await page.until(() => bar() !== null, "the bar");
  });

  it("keeps a refusal in the pill until the next copy", async () => {
    const page = await copiedThree();
    await page.click(page.canvasKey(3, 13));
    await page.key("v", { ctrl: true });
    await page.until(() => page.shows("would land off the keyboard"), "the refusal");
    await page.key("c", { ctrl: true });
    expect(page.shows("would land off the keyboard")).toBe(false);
  });

  it("pastes Glove80 keys onto Go60 with shape and thumb preview, and refuses upper thumbs whole", async () => {
    let gloveText = "";
    let upperThumbText = "";
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ state }) => {
      const facts = { board: "glove80", cols: 14, labels: state().labels };
      gloveText = serializeKeyClip(copyKeys(state().want, facts, 0, [{ row: 3, col: 1 }, { row: 3, col: 2 }, { row: 3, col: 6 }]));
      upperThumbText = serializeKeyClip(copyKeys(state().want, facts, 0, [{ row: 3, col: 1 }, { row: 0, col: 6 }]));
    });

    const page = await mountWorkbench(<KeymapCenter />, { board: offlineBoard("go60"), mode: "draft" });
    await page.dispatch({ type: "uiLayer", layer: 0 });
    const before = page.state().want.layers;

    // Paste Glove80 main keys + lower thumb onto Go60 home row.
    clipboard = gloveText;
    await page.click(page.canvasKey(2, 1));
    await page.key("v", { ctrl: true });
    await page.until(() => selectedKeys(page.state().selection).length === 3, "the pasted Go60 keys");
    expect(selectedKeys(page.state().selection)).toEqual([{ row: 2, col: 1 }, { row: 2, col: 2 }, { row: 0, col: 6 }]);

    // Open the clipboard bar: shows the Glove80 badge and outlines cross-board landing keys on hover.
    await page.click(chip()!);
    expect(document.querySelector("[data-testid=clip-board]")?.textContent).toBe("Glove80");
    await page.click(page.canvasKey(2, 9));
    point(true);
    expect(outlined()).toEqual(["0,7", "2,10", "2,9"]);
    point(false);
    expect(outlined()).toEqual([]);

    // Edge key on Go60 outlines nothing.
    await page.click(page.canvasKey(2, 13));
    point(true);
    expect(outlined()).toEqual([]);
    point(false);

    // Undo restores Go60 in one step.
    expect(await page.bench.io.travel("undo")).toEqual({ ok: true });
    expect(page.state().want.layers).toEqual(before);

    // Glove80 upper thumb is refused whole on Go60.
    clipboard = upperThumbText;
    await page.click(page.canvasKey(2, 1));
    await page.key("v", { ctrl: true });
    await page.until(() => page.shows("no thumb key there"), "the cross-board refusal");
    expect(page.state().want.layers).toEqual(before);
  });
});

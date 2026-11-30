// @vitest-environment happy-dom
// Several keys on the clipboard, on TailorKey: select keys, copy them with
// Ctrl or Command and C, paste them with V on another layer; they keep their
// shape, the pasted keys are selected, a toast says so, and it is one Undo step. The key menu
// says how many keys it copies and pastes, in both voices.

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { selectedKeys } from "../../model/key-selection";
import { getMessages } from "../messages/store";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { speak, VOICES } from "../../test/voices";
import { wantOf } from "../../workbench/draft/want";
import { termFor } from "../terms";
import { KeymapCenter } from "./KeymapCenter";

const COLS = 14;
const at = (page: Mounted, layer: number, row: number, col: number) => wantOf(page.state()).layers[layer][row * COLS + col];

let clipboard = "";
beforeEach(() => {
  clipboard = "";
  vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text: string) => {
    clipboard = text;
  });
  vi.spyOn(navigator.clipboard, "readText").mockImplementation(async () => clipboard);
});
afterEach(() => vi.restoreAllMocks());

async function open(): Promise<Mounted> {
  const page = await mountWorkbench(<KeymapCenter />, { fixture: "tailorkey", mode: "draft" });
  await page.dispatch({ type: "uiLayer", layer: 0 });
  return page;
}

function menuOn(page: Mounted, row: number, col: number) {
  act(() => {
    page.canvasKey(row, col).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 20, button: 2 }));
  });
}

describe("copying and pasting several keys", () => {
  it("pastes the selected keys in their shape on another layer, selects them, and undoes in one step", async () => {
    const page = await open();
    await page.click(page.canvasKey(3, 1));
    await page.click(page.canvasKey(3, 2), { ctrl: true });
    await page.click(page.canvasKey(4, 2), { ctrl: true });
    await page.key("c", { ctrl: true });
    await page.until(() => clipboard.includes("rynkbench/keys"), "the copy");
    expect(JSON.parse(clipboard).keys).toHaveLength(3);

    const before = wantOf(page.state()).layers;
    await page.dispatch({ type: "uiLayer", layer: 3 });
    await page.click(page.canvasKey(1, 1));
    await page.key("v", { ctrl: true });
    await page.until(() => selectedKeys(page.state().selection).length === 3, "the pasted keys selected");

    expect([at(page, 3, 1, 1), at(page, 3, 1, 2), at(page, 3, 2, 2)]).toEqual([at(page, 0, 3, 1), at(page, 0, 3, 2), at(page, 0, 4, 2)]);
    expect(selectedKeys(page.state().selection)).toEqual([{ row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 2 }]);
    expect(getMessages().toasts.map((toast) => toast.text)).toContain(termFor("clip.pasted", "technical", { count: 3, layer: "Gaming" }));

    expect(await page.bench.io.travel("undo")).toEqual({ ok: true });
    expect(wantOf(page.state()).layers).toEqual(before);
  });

  it("says when keys would land off the keyboard, and pastes nothing", async () => {
    const page = await open();
    await page.click(page.canvasKey(3, 1));
    await page.click(page.canvasKey(3, 2), { ctrl: true });
    await page.key("c", { ctrl: true });
    await page.until(() => clipboard.includes("rynkbench/keys"), "the copy");
    const before = wantOf(page.state()).layers;
    await page.click(page.canvasKey(3, 13));
    await page.key("v", { ctrl: true });
    await page.until(() => page.shows("would land off the keyboard"), "the refusal");
    expect(wantOf(page.state()).layers).toEqual(before);
  });

  for (const voice of VOICES) {
    it(`the key menu says how many keys, in the ${voice} voice`, async () => {
      speak(voice);
      const page = await open();
      await page.click(page.canvasKey(3, 1));
      await page.click(page.canvasKey(3, 2), { ctrl: true });
      menuOn(page, 3, 2);
      expect(page.shows(termFor("clip.copyMany", voice, { count: 2 }))).toBe(true);
      expect(page.shows(termFor("clip.pasteOne", voice))).toBe(true);
      await page.click(page.button(termFor("clip.copyMany", voice, { count: 2 })));
      await page.until(() => clipboard.includes("rynkbench/keys"), "the copy");

      menuOn(page, 0, 0);
      expect(page.shows(termFor("clip.copyOne", voice))).toBe(true);
      expect(page.shows(termFor("clip.pasteMany", voice, { count: 2 }))).toBe(true);
    });
  }
});

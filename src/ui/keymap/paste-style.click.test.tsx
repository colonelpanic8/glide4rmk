// @vitest-environment happy-dom
// Paste style on the simulated Glove80 and the offline Go60: copy a lit key
// from its menu, then the key menu's Paste style gives another key only that
// light; what the key does stays, and it is one Undo step.
// Keys copied without their lights cannot be pasted as style. In both voices.

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LightingEffect } from "../../model/lighting-types";
import type { BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { offlineBoard } from "../../session/offline/board";
import { getMessages } from "../messages/store";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { speak, VOICES } from "../../test/voices";
import { termFor } from "../terms";
import { KeymapCenter } from "./KeymapCenter";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const BOARDS: Array<[string, BoardSpec]> = [
  ["Glove80", glove80Board],
  ["Go60", offlineBoard("go60")],
];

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

/** Two keys with LEDs on the same row, the first lit red on layer 0. */
async function open(board: BoardSpec) {
  const page = await mountWorkbench(<KeymapCenter />, { board, mode: "draft" });
  await page.dispatch({ type: "uiLayer", layer: 0 });
  const lit = page.bench.bundle.model.keys.filter((key) => key.ledId !== undefined);
  const [from, to] = lit.filter((key) => key.row === lit[0].row);
  expect(await page.bench.io.apply("set_key_effects", { layer: 0, cells: [{ led: from.ledId!, effect: red }] })).toEqual({ ok: true });
  return { page, from, to };
}

function menuOn(page: Mounted, row: number, col: number) {
  act(() => {
    page.canvasKey(row, col).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 20, button: 2 }));
  });
}

const lightOf = (page: Mounted, led: number) => page.state().want.scenes.find((cell) => cell.layer === 0 && cell.led_id === led)?.effect;
const lastToast = () => getMessages().toasts.at(-1)?.text;
const bindingAt = (page: Mounted, row: number, col: number) => page.state().want.layers[0][row * page.bench.bundle.caps.num_cols + col];

describe("Paste style", () => {
  for (const [name, board] of BOARDS) {
    it(`gives a key only the copied light on the ${name}, in one Undo step`, async () => {
      const { page, from, to } = await open(board);
      menuOn(page, from.row, from.col);
      await page.click(page.button(termFor("clip.copyOne", "technical")));
      await page.until(() => clipboard.includes("rynkbench/keys"), "the copy");

      const binding = bindingAt(page, to.row, to.col);
      expect(lightOf(page, to.ledId!)).toBeUndefined();
      menuOn(page, to.row, to.col);
      await page.click(page.button(termFor("clip.pasteStyleOne", "technical")));
      await page.until(() => lightOf(page, to.ledId!) !== undefined, "the pasted light");

      expect(lightOf(page, to.ledId!)).toEqual(red);
      expect(bindingAt(page, to.row, to.col)).toEqual(binding);

      expect(await page.bench.io.travel("undo")).toEqual({ ok: true });
      expect(lightOf(page, to.ledId!)).toBeUndefined();
    });
  }

  for (const voice of VOICES) {
    it(`says what it pastes, and why not before a copy, in the ${voice} voice`, async () => {
      speak(voice);
      const { page, from, to } = await open(glove80Board);
      menuOn(page, to.row, to.col);
      const before = page.button(termFor("clip.pasteStyleOne", voice));
      expect(before.getAttribute("aria-disabled")).toBe("true");
      expect(before.getAttribute("title")).toBe(termFor("clip.empty", voice));

      menuOn(page, from.row, from.col);
      await page.click(page.button(termFor("clip.copyOne", voice)));
      await page.until(() => clipboard.includes("rynkbench/keys"), "the copy");
      menuOn(page, to.row, to.col);
      const style = page.button(termFor("clip.pasteStyleOne", voice));
      expect(style.getAttribute("aria-disabled")).toBeNull();
      await page.click(style);
      await page.until(() => lightOf(page, to.ledId!) !== undefined, "the pasted light");
      const [head] = termFor("clip.pastedStyleOne", voice, { layer: "\u0000" }).split("\u0000");
      expect(lastToast()?.startsWith(head)).toBe(true);
    });
  }
});

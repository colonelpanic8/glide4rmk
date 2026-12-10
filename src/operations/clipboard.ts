// The key clipboard's plan: what a copy takes, where a paste lands, and
// whether a paste still targets its keys once the clipboard has been read.
// The gestures and the system clipboard are the screen's
// (`ui/keymap/useKeyClipboard.ts`); the paste itself is the `paste_keys`
// operation, through `io`. Pure.

import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import type { Selection } from "../model/workbench-state";
import { same } from "../model/deep-equal";
import { selectedKeys } from "../model/key-selection";
import { keyGrid, landing, relativePlaces, type KeyGrid, type Landing, type MatrixPlace } from "../model/key-grid";
import type { ClipKey, KeyClip } from "../model/clip";
import { profileById } from "../model/boards/profiles";
import { canTransferBetween, thumbTransferMap } from "../model/boards/transfer";
import type { KeyboardImage } from "../sync/image";
import { usedBehaviors } from "./clip-behaviors";
import type { KeyPlace, KeySet } from "./keys";
import type { OperationFacts } from "./types";

/** The layout a copy or paste keystroke is judged against. */
/** A key of the board and its LED, for copying and pasting lights. */
export interface KeyLed {
  row: number;
  col: number;
  led: number;
}

export interface ClipboardBoard {
  layers: KeyAction[][];
  cols: number;
}

/** The key a copy or paste acts on, with what it held when the keystroke arrived. */
export type ClipboardTarget = KeySet;

export type ClipboardPlan =
  | { kind: "ignore" }
  | { kind: "copy"; target: ClipboardTarget; keys: KeySet[] }
  | { kind: "paste"; target: ClipboardTarget };

function actionAt(board: ClipboardBoard, { layer, row, col }: KeyPlace): KeyAction | undefined {
  return board.layers[layer]?.[row * board.cols + col];
}

/** What a copy or paste keystroke does, given the layout as it is now. Copy
 *  takes every selected key; paste lands the top-left copied key on the last
 *  selected one. */
export function planClipboardAction(
  shortcut: "copy" | "paste" | null,
  selection: Selection | null,
  layer: number,
  board: ClipboardBoard,
): ClipboardPlan {
  if (shortcut === null || selection?.type !== "key") return { kind: "ignore" };
  const at = { layer, row: selection.row, col: selection.col };
  const action = actionAt(board, at);
  if (action === undefined) return { kind: "ignore" };
  const target = { ...at, action };
  if (shortcut === "copy") {
    const keys = selectedKeys(selection).flatMap((key) => {
      const held = actionAt(board, { layer, ...key });
      return held === undefined ? [] : [{ layer, row: key.row, col: key.col, action: held }];
    });
    return { kind: "copy", target, keys };
  }
  return { kind: "paste", target };
}

/** Whether a paste may still be applied once the clipboard has been read.
 *  Reading is asynchronous, so the key may have been rebound while the browser
 *  was deciding. */
export function pasteStillTargets(target: ClipboardTarget, board: ClipboardBoard): boolean {
  return same(actionAt(board, target), target.action);
}

/** A board's keys as rows and columns: its profile's key groups, else its matrix. */
export function boardGrid(board: string | null, image: Pick<KeyboardImage, "layers">, cols: number): KeyGrid {
  const rows = cols > 0 ? Math.ceil((image.layers[0]?.length ?? 0) / cols) : 0;
  return keyGrid({ rows, cols }, board === null ? null : profileById(board)?.keyGroups);
}

/** The clip of these keys on a layer: each placed relative to the top-left
 *  one, with the behaviors they use. */
export function copyKeys(
  image: KeyboardImage,
  facts: Pick<OperationFacts, "board" | "cols" | "labels">,
  layer: number,
  keys: readonly MatrixPlace[],
  /** The board's keys with their LEDs: each copied key that has one carries its light. */
  leds: readonly KeyLed[] = [],
): KeyClip {
  const grid = boardGrid(facts.board, image, facts.cols);
  const places = relativePlaces(grid, keys);
  const copied = keys.flatMap((key, i): ClipKey[] => {
    const place = places[i];
    const action = image.layers[layer]?.[key.row * facts.cols + key.col];
    if (!place || action === undefined) return [];
    const led = leds.find((each) => each.row === key.row && each.col === key.col)?.led;
    if (led === undefined) return [{ place, action }];
    const light = image.scenes.find((cell) => cell.layer === layer && cell.led_id === led)?.effect ?? null;
    return [{ place, action, light }];
  });
  return { board: facts.board, keys: copied, behaviors: usedBehaviors(image, facts.labels, copied.map((key) => key.action)) };
}

/** Whether a clip's keys can keep their shape on this board: one key, copied
 *  on this board, or between two boards with a key-transfer mapping. */
export function clipFits(clip: KeyClip, board: string | null): boolean {
  return clip.keys.length === 1 || canTransferBetween(clip.board, board);
}

/** Where a clip's keys land when the top-left one goes on `to`; one key lands
 *  on `to`. Across two mapped boards, thumb keys translate through their map. */
export function clipLanding(clip: KeyClip, grid: KeyGrid, to: MatrixPlace, board: string | null = clip.board): Landing {
  if (clip.keys.length === 1) return { ok: true, keys: [{ row: to.row, col: to.col }] };
  const thumbs = clip.board === board ? null : thumbTransferMap(clip.board, board);
  return landing(grid, clip.keys.map((key) => key.place), to, thumbs ? { thumb: (t) => thumbs.get(t) } : undefined);
}

const AWAY = { left: "further right", right: "further left", down: "higher up", up: "lower down" } as const;

/** Why a paste does not land, in a sentence. */
export function landingMessage(landed: Exclude<Landing, { ok: true }>): string {
  if (landed.reason === "target") return "Select a key on the keyboard for the top-left copied key, then paste.";
  if (landed.reason === "thumb-target") return "The top-left copied key is on a main row: select a key on a main row for it, not a thumb key.";
  const n = landed.off.length;
  const tall = landed.off.includes("tall");
  const wide = landed.off.includes("wide");
  const ways = [...new Set(landed.off.flatMap((way) => (way in AWAY ? [AWAY[way as keyof typeof AWAY]] : [])))];
  const hint = tall && wide
    ? "This keyboard is too small for them."
    : tall
      ? "This keyboard does not have enough rows for them."
      : wide
        ? "This keyboard does not have enough columns for them."
        : landed.off.includes("thumb")
          ? "This keyboard has no thumb key there for them."
          : ways.length > 0
            ? `Select a key ${ways.join(" and ")} for the top-left key.`
            : "There are no keys there for them: select another key.";
  const count = n === landed.total ? `All ${n} keys` : `${n} of the ${landed.total} keys`;
  return `${count} would land off the keyboard, so nothing was pasted. ${hint}`;
}

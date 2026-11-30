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
import type { KeyClip } from "../model/clip";
import { profileById } from "../model/boards/profiles";
import type { KeyboardImage } from "../sync/image";
import { usedBehaviors } from "./clip-behaviors";
import type { KeyPlace, KeySet } from "./keys";
import type { OperationFacts } from "./types";

/** The layout a copy or paste keystroke is judged against. */
export interface ClipboardBoard {
  layers: KeyAction[][];
  cols: number;
  /** Whether a write to the key is still in flight. */
  writing: (place: KeyPlace) => boolean;
}

/** The key a copy or paste acts on, with what it held when the keystroke arrived. */
export type ClipboardTarget = KeySet;

export type ClipboardPlan =
  | { kind: "ignore" }
  | { kind: "blocked"; message: string }
  | { kind: "copy"; target: ClipboardTarget; keys: KeySet[] }
  | { kind: "paste"; target: ClipboardTarget };

function actionAt(board: ClipboardBoard, { layer, row, col }: KeyPlace): KeyAction | undefined {
  return board.layers[layer]?.[row * board.cols + col];
}

/** What a copy or paste keystroke does, given the layout as it is now. Copy
 *  takes every selected key; paste lands the top-left copied key on the last
 *  selected one. A key with a write in flight is not pasted over: the
 *  optimistic value would race the device's answer. */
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
  if (board.writing(at)) return { kind: "blocked", message: "Wait for the selected key's current write to finish before pasting." };
  return { kind: "paste", target };
}

/** Whether a paste may still be applied once the clipboard has been read.
 *  Reading is asynchronous, so the key may have been rebound, or a write
 *  started on it or on a key the paste lands on, while the browser was deciding. */
export function pasteStillTargets(target: ClipboardTarget, board: ClipboardBoard, lands: readonly MatrixPlace[] = []): boolean {
  if (board.writing(target) || lands.some((key) => board.writing({ layer: target.layer, ...key }))) return false;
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
): KeyClip {
  const grid = boardGrid(facts.board, image, facts.cols);
  const places = relativePlaces(grid, keys);
  const copied = keys.flatMap((key, i) => {
    const place = places[i];
    const action = image.layers[layer]?.[key.row * facts.cols + key.col];
    return place && action !== undefined ? [{ place, action }] : [];
  });
  return { board: facts.board, keys: copied, behaviors: usedBehaviors(image, facts.labels, copied.map((key) => key.action)) };
}

/** Whether a clip's keys keep their shape here: copied on this board, or one key. */
export function clipFits(clip: KeyClip, board: string | null): boolean {
  return clip.keys.length === 1 || clip.board === board;
}

/** Where a clip's keys land when the top-left one goes on `to`; one key lands on `to`. */
export function clipLanding(clip: KeyClip, grid: KeyGrid, to: MatrixPlace): Landing {
  if (clip.keys.length === 1) return { ok: true, keys: [{ row: to.row, col: to.col }] };
  return landing(grid, clip.keys.map((key) => key.place), to);
}

const AWAY = { left: "further right", right: "further left", down: "higher up", up: "lower down" } as const;

/** Why a paste does not land, in a sentence. */
export function landingMessage(landed: Exclude<Landing, { ok: true }>): string {
  if (landed.reason === "target") return "Select a key on the keyboard for the top-left copied key, then paste.";
  if (landed.reason === "thumb-target") return "The top-left copied key is on a main row: select a key on a main row for it, not a thumb key.";
  const n = landed.off.length;
  const ways = [...new Set(landed.off.flatMap((way) => (way in AWAY ? [AWAY[way as keyof typeof AWAY]] : [])))];
  const hint = ways.length > 0
    ? `Select a key ${ways.join(" and ")} for the top-left key.`
    : landed.off.includes("thumb")
      ? "This keyboard has no thumb key there for them."
      : "There are no keys there for them: select another key.";
  const count = n === landed.total ? `All ${n} keys` : `${n} of the ${landed.total} keys`;
  return `${count} would land off the keyboard, so nothing was pasted. ${hint}`;
}

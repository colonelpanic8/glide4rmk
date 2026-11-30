// The key clipboard's plan: what a copy takes, where a paste lands, and
// whether a paste still targets its key once the clipboard has been read.
// The gestures and the system clipboard are the screen's
// (`ui/keymap/useKeyClipboard.ts`); the paste itself goes through `io`. Pure.

import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import type { Selection } from "../model/workbench-state";
import { same } from "../model/deep-equal";
import type { KeyPlace, KeySet } from "./keys";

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
  | { kind: "copy"; target: ClipboardTarget }
  | { kind: "paste"; target: ClipboardTarget };

function actionAt(board: ClipboardBoard, { layer, row, col }: KeyPlace): KeyAction | undefined {
  return board.layers[layer]?.[row * board.cols + col];
}

/** What a copy or paste keystroke does, given the layout as it is now. A key
 *  with a write in flight is not pasted over: the optimistic value would race
 *  the device's answer. */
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
  if (shortcut === "copy") return { kind: "copy", target };
  if (board.writing(at)) return { kind: "blocked", message: "Wait for the selected key's current write to finish before pasting." };
  return { kind: "paste", target };
}

/** Whether a paste may still be applied once the clipboard has been read.
 *  Reading is asynchronous, so the key may have been rebound, or a write
 *  started on it, while the browser was deciding. */
export function pasteStillTargets(target: ClipboardTarget, board: ClipboardBoard): boolean {
  if (board.writing(target)) return false;
  return same(actionAt(board, target), target.action);
}

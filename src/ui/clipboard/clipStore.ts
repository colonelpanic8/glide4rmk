// What the Magic Clipboard holds for this workbench: the last keys, layers,
// combos or behaviors copied or pasted here, the text, how many, and what the
// bar shows of them (where keys are on the board, for its picture; the names of
// the rest, for its list). The bar, the menus, the lists and Ctrl/⌘ V read it;
// a paste still reads the system clipboard first and falls back to this text
// when the browser refuses (ADR 0045). Copying always replaces what was on it.
// Nothing is kept in the browser: it ends with the workbench (ADR 0024). A clip
// copied in another tab shows here only once it has been pasted.

import type { KeyClip } from "../../model/clip";
import type { MatrixPlace } from "../../model/key-grid";
import { clipCount, KIND_WORD, type AnyClip } from "../../operations";
import { createWorkbenchStore, useWorkbenchStore } from "../workbench-store";

interface Held {
  text: string;
  count: number;
  /** The board it was copied on; null for one GLIDE4RMK does not know, or behaviors (any board). */
  board: string | null;
  /** How many behaviors came along with what was copied. */
  uses: number;
}

export type HeldClip = Held &
  (
    | {
        kind: "keys";
        clip: KeyClip;
        /** The keys on this board the clip was copied from or pasted onto. */
        keys: MatrixPlace[];
      }
    | {
        kind: "layers" | "combos" | "behaviors";
        /** What each copied item is called, for the bar's list. */
        names: string[];
      }
  );

/** What the bar holds of copied keys. */
export function heldKeys(clip: KeyClip, text: string, keys: MatrixPlace[]): HeldClip {
  return { kind: "keys", clip, text, keys, count: clip.keys.length, board: clip.board, uses: clip.behaviors.length };
}

/** What the bar holds of a clip read from text; keys landed on `keys`. */
export function heldOf(clip: AnyClip, text: string, keys: MatrixPlace[] = []): HeldClip {
  const count = clipCount(clip);
  switch (clip.kind) {
    case "keys":
      return heldKeys(clip.clip, text, keys);
    case "layers":
      return { kind: "layers", text, count, board: clip.clip.board, uses: clip.clip.behaviors.length, names: clip.clip.layers.map((layer) => layer.name) };
    case "combos":
      return { kind: "combos", text, count, board: clip.clip.board, uses: clip.clip.behaviors.length, names: clip.clip.combos.map((combo) => combo.label) };
    case "behaviors":
      return { kind: "behaviors", text, count, board: null, uses: 0, names: clip.items.map(behaviorName) };
  }
}

/** A copied behavior's name, or its kind and slot as the library shows an unnamed one ("Fork 0"). */
function behaviorName(item: { kind: keyof typeof KIND_WORD; name: string; slot?: number }): string {
  if (item.name) return item.name;
  const word = KIND_WORD[item.kind];
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}${item.slot === undefined ? "" : ` ${item.slot}`}`;
}

const held = createWorkbenchStore<HeldClip | null>(null);
/** The bar closed to its chip: by its close button or any paste; the next copy opens it. */
const closed = createWorkbenchStore(false);

export const magicClipboard = {
  get: held.get,
  /** A copy: it replaces what was held, and the bar opens. */
  copied(next: HeldClip): void {
    held.set(next);
    closed.set(false);
  },
  /** A paste: what was pasted is held (it may have come from another tab) and the bar closes to its chip. */
  pasted(next: HeldClip): void {
    if (held.get()?.text !== next.text) held.set(next);
    closed.set(true);
  },
  clear(): void {
    held.set(null);
    closed.set(false);
  },
  setClosed: closed.set,
};

export function useHeldClip(): HeldClip | null {
  return useWorkbenchStore(held);
}

export function useClipBarClosed(): boolean {
  return useWorkbenchStore(closed);
}

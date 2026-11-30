// What the key clipboard holds for this workbench: the last clip copied or
// pasted here, its text, how many keys, and where those keys are on the board
// (copied from, or pasted onto), for the bar's picture. The bar, the key menu
// and Ctrl/⌘ V read it; a paste still reads the system clipboard first and
// falls back to this text when the browser refuses. Nothing is kept in the
// browser: it ends with the workbench (ADR 0024). A clip copied in another tab
// shows here only once it has been pasted.

import type { KeyClip } from "../../model/clip";
import type { MatrixPlace } from "../../model/key-grid";
import { createWorkbenchStore, useWorkbenchStore } from "../workbench-store";

export interface HeldClip {
  clip: KeyClip;
  text: string;
  count: number;
  /** The keys on this board the clip was copied from or pasted onto. */
  keys: MatrixPlace[];
}

const held = createWorkbenchStore<HeldClip | null>(null);
/** The bar closed to its chip: by its close button or any paste; the next copy opens it. */
const closed = createWorkbenchStore(false);

export const keyClipboard = {
  get: held.get,
  /** A copy: the clip is held and the bar opens. */
  copied(clip: KeyClip, text: string, keys: MatrixPlace[]): void {
    held.set({ clip, text, count: clip.keys.length, keys });
    closed.set(false);
  },
  /** A paste: the clip is held (it may have come from another tab) and the bar closes to its chip. */
  pasted(clip: KeyClip, text: string, keys: MatrixPlace[]): void {
    if (held.get()?.text !== text) held.set({ clip, text, count: clip.keys.length, keys });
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

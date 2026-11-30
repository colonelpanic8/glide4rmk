// What every list that copies its rows shares besides its parts
// (ListClipboard.tsx): the tint of a picked row, and Ctrl/⌘ C and V in the
// list, which copy the pick (or the active row) and paste there.

import type { KeyboardEvent } from "react";
import { keyClipboardShortcut } from "../keymap/clipboardShortcut";

/** A picked row's tint, the same in every list. */
export const PICKED = "border-accent bg-accent-dim/40";

/** Ctrl/⌘ C and V in a list: the list's own copy and paste, never the canvas's. */
export function onClipKeys(copy: () => void, paste: () => void) {
  return (event: KeyboardEvent) => {
    const shortcut = keyClipboardShortcut(event.nativeEvent);
    if (shortcut === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (shortcut === "copy") copy();
    else paste();
  };
}


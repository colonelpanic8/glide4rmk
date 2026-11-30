// Picking a group of rows in a list (layers, combos, behaviors), as GLIDE's
// groupClip.js: Ctrl/⌘-click picks or unpicks a row, a plain click ends the
// pick and does what a click does. Copy in a row's menu copies the whole pick
// when the row is in it. After Copy the pick says Copied until it changes; a
// paste ends it.
// Each list keeps its own pick, so a mix of kinds is never copied.

import { useState, type MouseEvent } from "react";

/** Ctrl or ⌘ held: a click that picks. */
export const picks = (event: Pick<MouseEvent, "ctrlKey" | "metaKey">) => event.ctrlKey || event.metaKey;

export interface Picker<Id> {
  picked: ReadonlySet<Id>;
  isPicked: (id: Id) => boolean;
  /** Copy was pressed and the pick has not changed since. */
  copied: boolean;
  /** A row's click: picks with Ctrl/⌘, else ends the pick and runs `plain`. */
  click: (event: MouseEvent, id: Id, plain: () => void) => void;
  /** The rows a row's own action takes: the whole pick when the row is in it. */
  rowsFor: (id: Id) => Id[];
  markCopied: () => void;
  clear: () => void;
}

export function usePick<Id>(): Picker<Id> {
  const [picked, setPicked] = useState<ReadonlySet<Id>>(new Set());
  const [copied, setCopied] = useState(false);
  const clear = () => {
    setPicked(new Set());
    setCopied(false);
  };
  return {
    picked,
    isPicked: (id) => picked.has(id),
    copied,
    click(event, id, plain) {
      if (!picks(event)) {
        if (picked.size > 0) clear();
        plain();
        return;
      }
      event.preventDefault();
      const next = new Set(picked);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setPicked(next);
      setCopied(false);
    },
    rowsFor: (id) => (picked.has(id) ? [...picked] : [id]),
    markCopied: () => setCopied(true),
    clear,
  };
}

// What the clipboard bar says and draws, as GLIDE's (ui/keyMenu.jsx
// ClipboardBar): how much is on it, the behaviors that came with it, Copy for
// the selected keys or Copied when they are what is on it, Paste with how many
// and why it is greyed, and which keys its small picture of the board lights.
// The words come from the terms table (`ui/terms.ts`) in the voice given. Pure.

import type { TermId, TermValues } from "../terms";
import type { HeldClip } from "./clipStore";

type Term = (id: TermId, values?: TermValues) => string;

export interface ClipBarState {
  held: HeldClip;
  /** How many keys are selected. */
  selected: number;
  /** The selected keys are what is on the clipboard. */
  copied: boolean;
}

export interface ClipBarWords {
  /** How much is on it: "3 keys". */
  what: string;
  /** The closed bar: "Clipboard: 3 keys". */
  chip: string;
  /** The behaviors that came with the keys, if any. */
  uses: string | null;
  /** Copy for the selection; null with nothing selected or when it is what is on it. */
  copy: string | null;
  paste: string;
  /** Why Paste is greyed, or null when it can be used. */
  pasteReason: string | null;
}

export function clipBarWords({ held, selected, copied }: ClipBarState, term: Term): ClipBarWords {
  const many = held.count > 1;
  const what = many ? term("clip.many", { count: held.count }) : term("clip.one");
  const behaviors = held.clip.behaviors.length;
  return {
    what,
    chip: term("clip.chip", { what }),
    uses: behaviors === 0 ? null : behaviors === 1 ? term("clip.usesOne") : term("clip.uses", { count: behaviors }),
    copy: selected === 0 || copied ? null : selected > 1 ? term("clip.copyMany", { count: selected }) : term("clip.copyOne"),
    paste: many ? term("clip.barPasteMany", { count: held.count }) : term("clip.barPasteOne"),
    pasteReason: selected > 0 ? null : many ? term("clip.pasteWhere") : term("clip.pasteWhereOne"),
  };
}

/** The keys the bar's picture lights, by `row,col`: those copied (or pasted)
 *  on this board. Null when there is no picture: one key, drawn as its face,
 *  or keys from another board. */
export function pictureKeys(held: HeldClip, board: string | null): ReadonlySet<string> | null {
  if (held.count < 2 || held.clip.board !== board) return null;
  return new Set(held.keys.map(({ row, col }) => `${row},${col}`));
}

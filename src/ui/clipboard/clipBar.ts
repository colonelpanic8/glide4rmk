// What the Magic Clipboard says, as GLIDE's (ui/keyMenu.jsx ClipboardBar,
// docs/specs/magic-clipboard.md): how much is on it, the behaviors that came
// with it, Copy for the selected keys or Copied when they are what is on it,
// Paste naming what it pastes and why it is greyed, where something else on
// the clipboard pastes, and which keys the bar's small picture lights. The
// words come from the terms table (`ui/terms.ts`) in the voice given. Pure.

import { clipFits, type ClipKind } from "../../operations";
import type { TermId, TermValues } from "../terms";
import type { HeldClip } from "./clipStore";

type Term = (id: TermId, values?: TermValues) => string;

const NOUN: Record<ClipKind, [TermId, TermId]> = {
  keys: ["clip.one", "clip.many"],
  layers: ["clip.layerOne", "clip.layerMany"],
  combos: ["clip.comboOne", "clip.comboMany"],
  behaviors: ["clip.behaviorOne", "clip.behaviorMany"],
};
const PASTE: Record<ClipKind, [TermId, TermId]> = {
  keys: ["clip.barPasteOne", "clip.barPasteMany"],
  layers: ["clip.pasteLayerOne", "clip.pasteLayerMany"],
  combos: ["clip.pasteComboOne", "clip.pasteComboMany"],
  behaviors: ["clip.pasteBehaviorOne", "clip.pasteBehaviorMany"],
};
const WHERE: Record<ClipKind, TermId> = {
  keys: "clip.whereKeys",
  layers: "clip.whereLayers",
  combos: "clip.whereCombos",
  behaviors: "clip.whereBehaviors",
};

/** "3 keys", "1 layer", "2 combos". */
export function clipWhat(kind: ClipKind, count: number, term: Term): string {
  const [one, many] = NOUN[kind];
  return count === 1 ? term(one) : term(many, { count });
}

const COPY_ONE: Record<Exclude<ClipKind, "keys">, TermId> = { layers: "clip.copyLayer", combos: "clip.copyCombo", behaviors: "clip.copyBehavior" };

/** A row's Copy: "Copy layer", or "Copy 2 layers" when it copies the pick it is in. */
export function copyLabel(kind: Exclude<ClipKind, "keys">, count: number, term: Term): string {
  return count === 1 ? term(COPY_ONE[kind]) : term("clip.copyPicked", { what: clipWhat(kind, count, term) });
}

/** "Paste layer", "Paste 2 combos". */
export function pasteLabel(kind: ClipKind, count: number, term: Term): string {
  const [one, many] = PASTE[kind];
  return count === 1 ? term(one) : term(many, { count });
}

/** Why a Paste for `kind` is greyed: the clipboard is empty, or holds something
 *  that pastes elsewhere ("in its list"); null when it holds `kind`. */
export function pasteBlocked(held: HeldClip | null, kind: ClipKind, term: Term): string | null {
  if (!held) return term("clip.empty");
  if (held.kind === kind) return null;
  return term(held.count === 1 ? "clip.elsewhereOne" : "clip.elsewhereMany", { what: clipWhat(held.kind, held.count, term), where: term(WHERE[held.kind]) });
}

/** What a list's own Paste says: what it pastes when the clipboard holds its kind, else plain. */
export function listPasteLabel(held: HeldClip | null, kind: ClipKind, term: Term): string {
  return pasteLabel(kind, held?.kind === kind ? held.count : 1, term);
}

export interface ClipBarState {
  held: HeldClip;
  /** How many keys are selected. */
  selected: number;
  /** The selected keys are what is on the clipboard. */
  copied: boolean;
  /** The board currently open, to check whether keys from another board fit. */
  board?: string | null;
}

export interface ClipBarWords {
  /** How much is on it: "3 keys", "2 layers". */
  what: string;
  /** The closed bar: "Clipboard: 3 keys". */
  chip: string;
  /** The behaviors that came with it, if any. */
  uses: string | null;
  /** Copy for the selected keys; null with none selected or when they are what is on it. */
  copy: string | null;
  paste: string;
  /** Why Paste is greyed, or null when it can be used. */
  pasteReason: string | null;
}

export function clipBarWords({ held, selected, copied, board }: ClipBarState, term: Term): ClipBarWords {
  const many = held.count > 1;
  const what = clipWhat(held.kind, held.count, term);
  const keys = held.kind === "keys";
  const incompatible = keys && board !== undefined && !clipFits(held.clip, board);
  return {
    what,
    chip: term("clip.chip", { what }),
    uses: held.uses === 0 ? null : held.uses === 1 ? term("clip.usesOne") : term("clip.uses", { count: held.uses }),
    copy: selected === 0 || copied ? null : selected > 1 ? term("clip.copyMany", { count: selected }) : term("clip.copyOne"),
    paste: pasteLabel(held.kind, held.count, term),
    pasteReason: incompatible
      ? term("clip.otherBoard")
      : !keys || selected > 0
        ? null
        : many
          ? term("clip.pasteWhere")
          : term("clip.pasteWhereOne"),
  };
}

/** The keys the bar's picture lights, by `row,col`: those copied (or pasted)
 *  on this board. Null when there is no picture: one key, drawn as its face,
 *  something other than keys, or keys from another board. */
export function pictureKeys(held: HeldClip, board: string | null): ReadonlySet<string> | null {
  if (held.kind !== "keys" || held.count < 2 || held.clip.board !== board) return null;
  return new Set(held.keys.map(({ row, col }) => `${row},${col}`));
}

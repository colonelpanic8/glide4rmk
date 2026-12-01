// The Behavior Library's rows as screens show them, as in GLIDE (docs/specs/ui/
// behaviors.md there). Which rows there are, how each is used and where, and
// what it uses are built in the workbench (workbench/behavior-rows.ts, ADR 0053);
// this file words them: the name in the app's voice, the detail line, what it
// uses by name. The library lists, All your behaviors and Delete read the same
// rows. Pure.

import type { Fork, Morse } from "../../model/action-types";
import { morsePatternGlyph } from "../../model/morse";
import type { BehaviorKind } from "../../model/behavior-labels";
import type { BehaviorUse } from "../../domain";
import { termFor, type TermId, type Wording } from "../terms";
import { actionLabel, keyActionGlyph, type TextContext } from "../labels";
import { morseProfileSummary } from "../morse-profile";
import type { SiteRef } from "../../workbench/usage";
import {
  BEHAVIOR_ORDER,
  allBehaviorRows,
  behaviorRows,
  ownBehaviorName,
  unusedBehaviorRows,
  type BehaviorRow,
  type BehaviorRowsInput,
  type BehaviorStored,
} from "../../workbench/behavior-rows";

export type LibraryKind = BehaviorKind;

/** Something a behavior uses: another behavior (which can be opened) or a layer. */
export interface UsedThing {
  label: string;
  behavior: { kind: LibraryKind; slot: number } | null;
}

export interface LibraryRow {
  kind: LibraryKind;
  /** The firmware's slot number, which keys refer to. */
  index: number;
  /** Its name, or the kind and number when it has none. */
  name: string;
  /** Whether `name` is one someone gave it. */
  named: boolean;
  description: string;
  /** A short line under the name. */
  detail: string;
  /** How many places use it (through the tap patterns and macros between); null when the kind is not referred to by keys (forks apply everywhere). */
  uses: number | null;
  /** Used by a place, only by tap patterns or macros nothing uses, or not at all. */
  use: BehaviorUse;
  /** Where it is used, for the row, Show me and Delete. */
  places: SiteRef[];
  /** What it uses, in order. */
  refersTo: UsedThing[];
}

interface KindInfo {
  /** The list's name, in both voices (ui/terms.ts). */
  term: TermId;
  /** One of them, in the row name ("Macro 3"), in both voices. */
  one: TermId;
}

export const LIBRARY_KINDS: Record<LibraryKind, KindInfo> = {
  macros: { term: "section.macros", one: "kind.macro" },
  morse: { term: "section.morse", one: "kind.morse" },
  forks: { term: "section.forks", one: "kind.fork" },
  profiles: { term: "section.profiles", one: "kind.profile" },
};

export const LIBRARY_ORDER: readonly LibraryKind[] = BEHAVIOR_ORDER;

export interface LibraryInput extends BehaviorRowsInput {
  /** The app's voice for row names (ui/terms.ts). */
  wording: Wording;
  /** How details read: modifiers for the chosen computer, layer keys as their layers' names. */
  text: TextContext;
}

/** A behavior's name as rows show it: its own, or the kind and number. */
export function behaviorTitle(kind: LibraryKind, slot: number, input: Pick<LibraryInput, "labels" | "profiles" | "wording">): string {
  return ownBehaviorName(kind, slot, input) ?? `${termFor(LIBRARY_KINDS[kind].one, input.wording)} ${slot}`;
}

function morseDetail(morse: Morse, text: TextContext): string {
  return morse.actions.map(([pattern, action]) => `${morsePatternGlyph(pattern)} ${actionLabel(action, text)}`).join(" · ");
}

function forkDetail(fork: Fork, morse: readonly Morse[], text: TextContext): string {
  const glyph = (action: Fork["trigger"]) => keyActionGlyph(action, morse, text).text || "nothing";
  return `${glyph(fork.trigger)} → ${glyph(fork.positive_output)}, else ${glyph(fork.negative_output)}`;
}

function detailOf(stored: BehaviorStored, input: LibraryInput): string {
  switch (stored.kind) {
    case "macros":
      return stored.preview;
    case "morse":
      return morseDetail(stored.morse, input.text);
    case "forks":
      return forkDetail(stored.fork, input.morse, input.text);
    case "profiles":
      return morseProfileSummary(stored.entry.profile);
  }
}

/** A workbench row as screens show it. */
function worded(one: BehaviorRow, input: LibraryInput): LibraryRow {
  return {
    kind: one.kind,
    index: one.index,
    name: behaviorTitle(one.kind, one.index, input),
    named: one.ownName !== null,
    description: one.description,
    detail: detailOf(one.stored, input),
    uses: one.uses,
    use: one.use,
    places: one.places,
    refersTo: one.refersTo.map((thing) =>
      "behavior" in thing
        ? { label: behaviorTitle(thing.behavior.kind, thing.behavior.slot, input), behavior: thing.behavior }
        : { label: input.text.names?.[thing.layer] ?? `Layer ${thing.layer}`, behavior: null },
    ),
  };
}

/** The rows of one list: the stored behaviors of that kind, in slot order. */
export function libraryRows(kind: LibraryKind, input: LibraryInput): LibraryRow[] {
  return behaviorRows(kind, input).map((one) => worded(one, input));
}

/** Every row of the kinds given, in the library's order. */
export function allRows(kinds: readonly LibraryKind[], input: LibraryInput): LibraryRow[] {
  return allBehaviorRows(kinds, input).map((one) => worded(one, input));
}

/** Rows nothing uses (or only unused ones do), across every kind: what "N not used" counts. */
export function unusedRows(input: LibraryInput): LibraryRow[] {
  return unusedBehaviorRows(input).map((one) => worded(one, input));
}

/** The usage badge: "3×", "not used", "only unused use it", or nothing for a kind keys do not refer to. */
export function usageBadge(one: LibraryRow, wording: Wording): { text: string; unused: boolean } | null {
  if (one.use === "unused") return { text: termFor("usage.notUsed", wording), unused: true };
  if (one.use === "only-by-unused") return { text: termFor("usage.onlyUnused", wording), unused: true };
  return one.uses === null ? null : { text: termFor("usage.times", wording, { count: one.uses }), unused: false };
}

/** Rows whose name, description or detail contains the search, any case. */
export function searchRows(rows: readonly LibraryRow[], search: string): LibraryRow[] {
  const query = search.trim().toLowerCase();
  if (!query) return [...rows];
  return rows.filter((one) => `${one.name} ${one.description} ${one.detail}`.toLowerCase().includes(query));
}

/** The question before deleting a behavior keys still use. */
export function stillUsedText(one: LibraryRow): { title: string; body: string } {
  const count = one.uses ?? 0;
  return {
    title: `${one.name} is still used in ${count} place${count === 1 ? "" : "s"}`,
    body: "What uses it will do nothing there until you give it something else.",
  };
}

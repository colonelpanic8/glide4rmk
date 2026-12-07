// The Behavior Library's rows without a screen (ADR 0020, 0053): one per stored
// behavior (macros, tap patterns, forks, tap-hold profiles), with its own name
// and description, how it is used (the usage report's answer, one per slot),
// where, what it uses and what it stores. A screen words them (ui/behaviors/
// library.ts); a Flow or WebMCP can read them as they are. Pure.

import type { Fork, MacroOp, Morse, MorseProfileEntry } from "../model/action-types";
import { forkIsEmpty, morseIsEmpty } from "../model/slots";
import { labelAt, type BehaviorKind, type BehaviorLabels } from "../model/behavior-labels";
import type { BehaviorUse, Ref } from "../domain";
import type { WorkbenchState } from "../model/workbench-state";
import { wantOf } from "./draft/want";
import { analyzeUsage, usageInputOf, type SiteRef, type UsageReport } from "./usage";
import { macroOpsOf, morseProfilesOf } from "../model/wanted";

export const BEHAVIOR_ORDER: readonly BehaviorKind[] = ["macros", "morse", "forks", "profiles"];

/** Something a behavior uses: another behavior, or a layer. */
export type BehaviorUsed = { behavior: { kind: BehaviorKind; slot: number } } | { layer: number };

/** What a row stores, for its detail line. */
export type BehaviorStored =
  | { kind: "macros"; preview: string }
  | { kind: "morse"; morse: Morse }
  | { kind: "forks"; fork: Fork }
  | { kind: "profiles"; entry: MorseProfileEntry };

export interface BehaviorRow {
  kind: BehaviorKind;
  /** The firmware's slot number, which keys refer to. */
  index: number;
  /** The name someone gave it; null when it has none. */
  ownName: string | null;
  description: string;
  /** How many places use it (through the tap patterns and macros between); null when keys do not refer to the kind (forks apply everywhere). */
  uses: number | null;
  /** Used by a place, only by tap patterns or macros nothing uses, or not at all. */
  use: BehaviorUse;
  /** Where it is used. */
  places: SiteRef[];
  /** What it uses, each once, in order. */
  refersTo: BehaviorUsed[];
  stored: BehaviorStored;
}

export interface BehaviorRowsInput {
  usage: UsageReport;
  /** The macro region, one entry per macro slot; an empty entry is a free slot. */
  macroOps: readonly MacroOp[][];
  morse: readonly Morse[];
  forks: readonly Fork[];
  profiles: readonly MorseProfileEntry[];
  labels: BehaviorLabels;
}

const REF_KIND: Partial<Record<Ref["kind"], BehaviorKind>> = { macro: "macros", morse: "morse", profile: "profiles" };

/** The things references point at, each once, in order: behaviors and layers. */
function usedThings(refs: readonly Ref[]): BehaviorUsed[] {
  const seen = new Set<string>();
  const out: BehaviorUsed[] = [];
  for (const ref of refs) {
    if (ref.kind === "cell" || ref.kind === "encoder" || ref.kind === "combo" || ref.kind === "fork") continue;
    const key = `${ref.kind}:${ref.index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = REF_KIND[ref.kind];
    out.push(kind ? { behavior: { kind, slot: ref.index } } : { layer: ref.index });
  }
  return out;
}

/** The name someone gave a behavior; null when it has none. */
export function ownBehaviorName(kind: BehaviorKind, slot: number, input: Pick<BehaviorRowsInput, "labels" | "profiles">): string | null {
  const own = kind === "profiles" ? input.profiles.find((entry) => entry.index === slot)?.name : labelAt(input.labels, kind, slot)?.name;
  return own || null;
}

function row(kind: BehaviorKind, index: number, input: BehaviorRowsInput, rest: Pick<BehaviorRow, "uses" | "use" | "places" | "refersTo" | "stored">): BehaviorRow {
  return { kind, index, ownName: ownBehaviorName(kind, index, input), description: labelAt(input.labels, kind, index)?.description ?? "", ...rest };
}

/** The rows of one kind: its stored behaviors, in slot order. */
export function behaviorRows(kind: BehaviorKind, input: BehaviorRowsInput): BehaviorRow[] {
  switch (kind) {
    case "macros":
      return input.usage.macros
        .filter((macro) => (input.macroOps[macro.index]?.length ?? 0) > 0)
        .map((macro) =>
          row(kind, macro.index, input, {
            uses: macro.refs.length,
            use: macro.use,
            places: macro.refSites,
            refersTo: usedThings(macro.refersTo),
            stored: { kind, preview: macro.preview },
          }),
        );
    case "morse":
      return input.usage.morse
        .filter((slot) => !morseIsEmpty(input.morse[slot.index]))
        .map((slot) =>
          row(kind, slot.index, input, {
            uses: slot.refs.length,
            use: slot.use,
            places: slot.refSites,
            refersTo: usedThings(slot.refersTo),
            stored: { kind, morse: input.morse[slot.index] },
          }),
        );
    case "forks":
      return input.forks.flatMap((fork, index) => {
        if (forkIsEmpty(fork)) return [];
        const usage = input.usage.forks.find((one) => one.index === index);
        return [row(kind, index, input, { uses: null, use: usage?.use ?? "used", places: [], refersTo: usedThings(usage?.refersTo ?? []), stored: { kind, fork } })];
      });
    case "profiles":
      return input.profiles.map((entry) => {
        const usage = input.usage.profiles.find((profile) => profile.index === entry.index);
        return row(kind, entry.index, input, {
          uses: usage?.refs.length ?? 0,
          use: usage?.use ?? "unused",
          places: usage?.refSites ?? [],
          refersTo: [],
          stored: { kind, entry },
        });
      });
  }
}

/** Every row of the kinds given, in the library's order. */
export function allBehaviorRows(kinds: readonly BehaviorKind[], input: BehaviorRowsInput): BehaviorRow[] {
  return BEHAVIOR_ORDER.filter((kind) => kinds.includes(kind)).flatMap((kind) => behaviorRows(kind, input));
}

/** Rows nothing uses (or only unused ones do), across every kind: what "N not used" counts. */
export function unusedBehaviorRows(input: BehaviorRowsInput): BehaviorRow[] {
  return allBehaviorRows(BEHAVIOR_ORDER, input).filter((one) => one.use !== "used");
}

/** The rows' input from what you want now: for a Flow or WebMCP, which have no screen to read it. */
export function behaviorRowsInputOf(state: WorkbenchState, cols: number): BehaviorRowsInput {
  return {
    usage: analyzeUsage(usageInputOf(wantOf(state), cols)),
    macroOps: macroOpsOf(state),
    morse: state.want.morse,
    forks: state.want.forks,
    profiles: morseProfilesOf(state),
    labels: state.labels,
  };
}

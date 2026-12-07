// What you want beside what the keyboard holds (ADR 0018, 0058). `state.base`
// is what the keyboard (or the file) held at the last read, read-back or save;
// `state.want` is what you want, and the draft is the difference, item by item;
// nothing is staged. Every change of what you want goes through `withWant`,
// which keeps it to what the keyboard keeps; every read through `withBase`,
// where each item you had not changed follows the keyboard. `state.basedOn`
// holds what a drafted item was based on where the keyboard has changed it
// since. Pure.

import type { WorkbenchState } from "../../model/workbench-state";
import {
  applyPatch,
  differences,
  itemKey,
  mutableLighting,
  patchBetween,
  rebase,
  valueAt,
  withValues,
  type KeyboardImage,
  type PatchEntry,
  type SyncItem,
} from "../../sync";
import type { LightingState } from "../../vendor/rynk-wasm/rynk_wasm";
import { sameValue } from "../../model/deep-equal";

/** What you want, kept to what the keyboard keeps: a part `base` lacks is
 *  absent, and there are no layer names where it keeps none. */
export function keptWant(base: KeyboardImage, want: KeyboardImage): KeyboardImage {
  const lacked = (Object.keys(want) as (keyof KeyboardImage)[]).filter((part) => base[part] === undefined && want[part] !== undefined);
  const names = base.metadata.length === 0 && want.metadata.length > 0;
  if (lacked.length === 0 && !names) return want;
  const kept = { ...want };
  for (const part of lacked) delete kept[part];
  return names ? { ...kept, metadata: [] } : kept;
}

/** The workbench wanting `want`. */
export function withWant(state: WorkbenchState, want: KeyboardImage): WorkbenchState {
  return { ...state, want: keptWant(state.base, want) };
}

/** The workbench with `base` as its base: each item you had not changed follows it. */
function following(state: WorkbenchState, base: KeyboardImage): WorkbenchState {
  return { ...state, base, want: keptWant(base, rebase(state.base, base, state.want)) };
}

/** The workbench after a read: the base is what the keyboard holds now, and
 *  each item you had not changed follows it. A drafted item the read finds
 *  changed keeps, in `basedOn`, the value it was based on, so Send's three-way
 *  check still sees the change made on the keyboard (ADR 0012). An item in
 *  `wrote` was written by the send this read follows: it is based on the read. */
export function withBase(state: WorkbenchState, read: KeyboardImage, wrote: readonly SyncItem[] = []): WorkbenchState {
  const drafted = draftOf(state).keys;
  const sent = new Set(wrote.map(itemKey));
  const kept = state.basedOn.filter(({ item }) => !sent.has(itemKey(item)));
  const settled = new Set([...sent, ...kept.map(({ item }) => itemKey(item))]);
  const moved = differences(state.base, read).filter(
    ({ item, from }) => from !== undefined && drafted.has(itemKey(item)) && !settled.has(itemKey(item)),
  );
  const basedOn = [...kept, ...moved.map(({ item, from }) => ({ item, value: from }))];
  return following({ ...state, basedOn }, read);
}

/** `basedOn` without what no longer applies: an item that left the draft, or
 *  one the keyboard holds again as it was based on. */
export function withBasisInUse(state: WorkbenchState): WorkbenchState {
  if (state.basedOn.length === 0) return state;
  const drafted = draftOf(state).keys;
  const basedOn = state.basedOn.filter(
    ({ item, value }) => drafted.has(itemKey(item)) && !sameValue(value, valueAt(state.base, item)),
  );
  return basedOn.length === state.basedOn.length ? state : { ...state, basedOn };
}

/** The draft with each item's `before` as what it was based on: what Send
 *  checks against and the kept draft keeps. */
export function draftWithBasis(state: WorkbenchState): PatchEntry[] {
  const basis = new Map(state.basedOn.map(({ item, value }) => [itemKey(item), value]));
  return draftOf(state).changes.map((change) => {
    const key = itemKey(change.item);
    return basis.has(key) ? { ...change, before: basis.get(key) } : change;
  });
}

/** The workbench after some items were read: `withBase` for those items. */
export function withStored(state: WorkbenchState, values: Iterable<{ item: SyncItem; value: unknown }>): WorkbenchState {
  return withBase(state, withValues(state.base, values));
}

/** Items of what you want set back to the base. */
export function withItemsAtBase(state: WorkbenchState, items: readonly SyncItem[]): WorkbenchState {
  return withWant(state, withValues(state.want, items.map((item) => ({ item, value: valueAt(state.base, item) }))));
}

/** The workbench with nothing drafted: what the keyboard holds. */
export const atBase = (state: WorkbenchState): WorkbenchState => withWant(state, state.base);

/* ---- the draft: computed once per change of base or want ---------------- */

export interface Draft {
  /** Each drafted item, with its value on the keyboard (`before`) and as you want it (`after`). */
  changes: readonly PatchEntry[];
  /** The drafted items' keys (`itemKey`). */
  keys: ReadonlySet<string>;
}

let last: { base: KeyboardImage; want: KeyboardImage; draft: Draft } | null = null;

export function draftOf(state: Pick<WorkbenchState, "base" | "want">): Draft {
  const { base, want } = state;
  if (last && last.base === base && last.want === want) return last.draft;
  const changes = patchBetween(base, want);
  const draft = { changes, keys: new Set(changes.map((change) => itemKey(change.item))) };
  last = { base, want, draft };
  return draft;
}

/** Whether an item differs from what the keyboard holds. */
export const isDrafted = (state: Pick<WorkbenchState, "base" | "want">, item: SyncItem): boolean => draftOf(state).keys.has(itemKey(item));

/** The workbench after parts were read from the keyboard (a lighting refresh,
 *  a topic, a write's answer): `withBase` for those parts. A part the keyboard
 *  was not known to have is set. */
export function withRead(state: WorkbenchState, parts: Partial<KeyboardImage>): WorkbenchState {
  return withBase(state, { ...state.base, ...parts });
}

/** The workbench after the lighting state was read: the report is the
 *  keyboard's; its controls (on, brightness, background) are read into the
 *  base, and what you want follows them where you had not changed them. */
export function withLightingRead(state: WorkbenchState, read: LightingState): WorkbenchState {
  if (!state.lightingState) return { ...state, lightingState: read };
  return { ...withRead(state, { lightingState: mutableLighting(read) }), lightingState: read };
}

/** The workbench as Undo or Redo would leave it; null when there is no step. */
export function travelled(state: WorkbenchState, direction: "undo" | "redo"): WorkbenchState | null {
  const step = (direction === "undo" ? state.history.past : state.history.future).at(-1);
  if (!step) return null;
  return withWant(state, applyPatch(state.want, step.changes, direction === "undo" ? "before" : "after"));
}

// What the draft holds, as the review window lists it (keys and encoders per
// layer, the slots, macros, layers, profiles, pointing, settings, each layer's
// lighting, the lock and battery lights, the lighting controls), and
// the draft as kept in the browser for that keyboard. All of it is computed
// from the draft (want.ts): the items that differ from what the keyboard
// holds. Pure: state in, plain data out.

import type { KeyAction } from "../../model/action-types";
import type { LightingOverlayCell } from "../../model/lighting-types";
import type { WorkbenchAction, WorkbenchState } from "../../model/workbench-state";
import type { Rules } from "../../model/lighting/rules";
import { stagedBetween } from "../../model/lighting/compare";
import { itemKey, valueAt, type KeyboardImage, type PatchEntry, type SyncItem } from "../../sync";
import { sameValue } from "../../model/deep-equal";
import { layerSceneCells, lightingBaseFor } from "../lighting-drafts";
import type { LayerStructure } from "../../model/layer-structure";
import { draftOf, draftWithBasis } from "./base";
import { layerChangeOf, mappedValue, onlyRewritten, type LayerChange } from "./layer-change";

export type DraftArea =
  | "keys"
  | "encoders"
  | "combos"
  | "morse"
  | "forks"
  | "macros"
  | "layers"
  | "profiles"
  | "pointing"
  | "settings"
  | "lighting"
  | "lightRules"
  | "lightingControls";

export interface DraftGroup {
  area: DraftArea;
  /** The layer the group is on; none for the slots and the lock and battery lights. */
  layer?: number;
  /** How many keys (or encoders, slots, LEDs) it changes. */
  count: number;
  /** On the layers group, when layers are deleted, added or moved: what changed. The keys,
   *  encoders and lights of the layers that changed slot, and every other item the change
   *  only rewrote (a combo, a key on another layer, a setting that names a moved layer), are
   *  counted in it, not on their own, so the change is discarded whole (ADR 0062). */
  structure?: LayerStructure;
  /** The groups counted in this one. */
  folded?: Array<Omit<DraftGroup, "count" | "folded" | "structure">>;
}

/** LEDs whose lock or battery rules differ between two rule tables. */
export function changedRuleLeds(draft: Rules, stored: Rules): Set<number> {
  const byLed = (table: Rules) => {
    const out = new Map<number, string>();
    for (const rule of table) out.set(rule.cell.led_id, (out.get(rule.cell.led_id) ?? "") + JSON.stringify(rule));
    return out;
  };
  const now = byLed(draft);
  const before = byLed(stored);
  return new Set([...now.keys(), ...before.keys()].filter((led) => now.get(led) !== before.get(led)));
}

/** The LEDs one layer's lighting change touches. */
function changedLeds(change: PatchEntry): number {
  const layer = (change.item as { layer: number }).layer;
  const cells = (side: unknown) => layerSceneCells((side as KeyboardImage["scenes"] | undefined) ?? [], layer);
  return stagedBetween(cells(change.after), cells(change.before)).size;
}

/** The group a drafted item is counted in. */
function groupOf(item: SyncItem): Omit<DraftGroup, "count"> {
  switch (item.kind) {
    case "key":
      return { area: "keys", layer: item.layer };
    case "encoder":
      return { area: "encoders", layer: item.layer };
    case "slot":
      return { area: item.table };
    case "lighting":
      return { area: "lighting", layer: item.layer };
    case "rules":
      return { area: "lightRules" };
    case "macros":
      return { area: "macros" };
    case "layerMetadata":
    case "defaultLayer":
      return { area: "layers" };
    case "morseProfile":
    case "holdTriggerPositions":
      return { area: "profiles" };
    case "pointing":
      return { area: "pointing" };
    case "behavior":
    case "behaviorOptions":
    case "autoMouseLayers":
      return { area: "settings" };
    case "lightingState":
    case "extension":
    case "extensionOverlay":
    case "effectParam":
    case "program":
    case "layerPolicy":
    case "wakeLayers":
      return { area: "lightingControls" };
  }
}

const AREA_ORDER: DraftArea[] = [
  "keys", "encoders", "combos", "morse", "forks", "macros", "layers", "profiles", "pointing", "settings",
  "lighting", "lightRules", "lightingControls",
];
const sameGroup = (a: Omit<DraftGroup, "count">, b: Omit<DraftGroup, "count">) => a.area === b.area && a.layer === b.layer;

/** How much one drafted item counts: LEDs for lights, one for anything else. */
function countOf(change: PatchEntry): number {
  if (change.item.kind === "lighting") return changedLeds(change);
  if (change.item.kind === "rules") return changedRuleLeds(change.after as Rules, change.before as Rules).size;
  return 1;
}

/** The drafted items a layer change only rewrote, by `itemKey`: they go with it. */
function rewrittenBy(state: WorkbenchState, change: LayerChange | null): Set<string> {
  if (!change) return new Set();
  return new Set(
    draftOf(state)
      .changes.filter(({ item, before, after }) => groupOf(item).area !== "layers" && onlyRewritten(change, item, before, after))
      .map(({ item }) => itemKey(item)),
  );
}

export function draftGroups(state: WorkbenchState): DraftGroup[] {
  const change = layerChangeOf(state);
  const rewritten = rewrittenBy(state, change);
  const groups: DraftGroup[] = [];
  let rewrittenCount = 0;
  for (const entry of draftOf(state).changes) {
    const count = countOf(entry);
    if (count === 0) continue;
    if (rewritten.has(itemKey(entry.item))) {
      rewrittenCount += count;
      continue;
    }
    const group = groupOf(entry.item);
    const found = groups.find((other) => sameGroup(other, group));
    if (found) found.count += count;
    else groups.push({ ...group, count });
  }
  const shown = change ? foldIntoLayers(groups, change.structure, rewrittenCount) : groups;
  return shown.sort((a, b) => AREA_ORDER.indexOf(a.area) - AREA_ORDER.indexOf(b.area) || (a.layer ?? 0) - (b.layer ?? 0));
}

/** A layer delete, add or move as one group: the layers group, with the keys, encoders and
 *  lights of every layer that changed slot, and what the change only rewrote, counted in it. */
function foldIntoLayers(groups: DraftGroup[], structure: LayerStructure, rewritten: number): DraftGroup[] {
  const moving = (group: DraftGroup) =>
    group.layer !== undefined && structure.slots.includes(group.layer) && ["keys", "encoders", "lighting"].includes(group.area);
  const folded = groups.filter(moving);
  const rest = groups.filter((group) => !moving(group) && group.area !== "layers");
  const own = groups.find((group) => group.area === "layers");
  const count = (own?.count ?? 0) + rewritten + folded.reduce((sum, group) => sum + group.count, 0);
  return [...rest, { area: "layers", count, structure, folded: folded.map(({ area, layer }) => ({ area, layer })) }];
}

/** The drafted items one group of the review window holds, with those of the groups counted
 *  in it; the layers group of a layer change also holds what the change only rewrote. */
export function groupItems(state: WorkbenchState, group: DraftGroup): SyncItem[] {
  const parts = [group, ...(group.folded ?? [])];
  const rewritten = rewrittenBy(state, layerChangeOf(state));
  const isLayerChange = group.area === "layers" && group.structure !== undefined;
  return draftOf(state)
    .changes.map((change) => change.item)
    .filter((item) => (rewritten.has(itemKey(item)) ? isLayerChange : parts.some((part) => sameGroup(groupOf(item), part))));
}

/** What a discard of one group of the review window sets, item by item (ADR 0062).
 *  - Without a layer change: each of its items goes back to what the keyboard holds.
 *  - The layer change itself: it goes whole. Its items go back to the keyboard's, and
 *    every other drafted item is mapped back through it, so an edit you made since keeps
 *    naming the layer it named; one that names a layer the discard takes away (an added
 *    one) goes back to the keyboard's too. Nothing names a slot a layer was moved to.
 *  - Another group while a layer change stays: each item gets the keyboard's value mapped
 *    through the change, so it names the layer it named on the keyboard where it is now. */
export function discardValues(state: WorkbenchState, group: DraftGroup): Array<{ item: SyncItem; value: unknown }> {
  const items = groupItems(state, group);
  const atBase = (item: SyncItem) => ({ item, value: valueAt(state.base, item) });
  const change = layerChangeOf(state);
  if (!change) return items.map(atBase);
  if (group.area !== "layers" || !group.structure) {
    return items.map((item) => {
      const base = valueAt(state.base, item);
      return { item, value: mappedValue(item, base, change.forward)?.value ?? base };
    });
  }
  const own = new Set(items.map(itemKey));
  const others = draftOf(state).changes.flatMap(({ item, before, after }) => {
    if (own.has(itemKey(item))) return [];
    const back = mappedValue(item, after, change.back);
    const value = back ? back.value : before;
    return sameValue(value, after) ? [] : [{ item, value }];
  });
  return [...items.map(atBase), ...others];
}

export const draftSize = (groups: readonly DraftGroup[]) => groups.reduce((sum, group) => sum + group.count, 0);

/** Layers whose lighting differs from what the keyboard stores, with how many LEDs. */
export function lightingLayers(state: WorkbenchState): Map<number, number> {
  return new Map(draftGroups(state).filter((group) => group.area === "lighting").map((group) => [group.layer!, group.count]));
}

/* ---- kept in the browser ----------------------------------------------- */

/** The draft as kept for a keyboard: each item with the value it was based on
 *  (`before`) and the value you want (`after`), so Send can still tell a change
 *  made on the keyboard since. */
export interface StoredDraft {
  version: 2;
  changes: PatchEntry[];
  /** How many changes, as the chip counts them. */
  size: number;
}

/** The shape kept before ADR 0018, converted once when read. */
interface StoredDraftV1 {
  keys: Array<{ layer: number; row: number; col: number; action: KeyAction; before?: KeyAction }>;
  slots?: Array<{ kind: "combos" | "morse" | "forks"; index: number; before: unknown; value: unknown }>;
  encoders: Array<{ layer: number; id: number; action: unknown }>;
  lighting: Record<number, LightingOverlayCell[]>;
  rules: Rules | null;
  size: number;
}

export type KeptDraft = StoredDraft | StoredDraftV1;

export function draftSnapshot(state: WorkbenchState): StoredDraft | null {
  const size = draftSize(draftGroups(state));
  return size === 0 ? null : { version: 2, changes: draftWithBasis(state), size };
}

/** A kept draft read back, or null when it is missing or not one. */
export function parseStoredDraft(raw: string | null): KeptDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredDraft & StoredDraftV1>;
    if (typeof value.size !== "number") return null;
    if (value.version === 2) return Array.isArray(value.changes) ? (value as StoredDraft) : null;
    return Array.isArray(value.keys) && Array.isArray(value.encoders) ? (value as StoredDraftV1) : null;
  } catch {
    return null;
  }
}

/** A kept draft as a patch on top of what the keyboard holds now (`base`). An
 *  item the old shape kept no based-on value for is based on what is there now. */
export function keptPatch(kept: KeptDraft, base: KeyboardImage, cols: number): PatchEntry[] {
  if ("version" in kept) return kept.changes;
  const entry = (item: SyncItem, after: unknown, before?: unknown): PatchEntry => ({
    item,
    before: before === undefined ? valueAt(base, item) : before,
    after,
  });
  return [
    ...kept.keys.map(({ layer, row, col, action, before }) => entry({ kind: "key", layer, offset: row * cols + col }, action, before)),
    ...(kept.slots ?? []).map(({ kind, index, value, before }) => entry({ kind: "slot", table: kind, index }, value, before)),
    ...kept.encoders.map(({ layer, id, action }) => entry({ kind: "encoder", layer, id }, action)),
    ...Object.entries(kept.lighting).map(([key, cells]) => {
      const layer = Number(key);
      const after = cells.map(({ led_id, effect }) => ({ layer, led_id, effect })).sort((a, b) => a.led_id - b.led_id);
      return entry({ kind: "lighting", layer }, after);
    }),
    ...(kept.rules ? [entry({ kind: "rules" }, kept.rules)] : []),
  ];
}

/** The actions that make a layer's lighting draft exactly `cells`. */
export function layerLightingActions(state: WorkbenchState, layer: number, cells: readonly LightingOverlayCell[]): WorkbenchAction[] {
  const keep = new Set(cells.map((cell) => cell.led_id));
  const gone = Object.keys(lightingBaseFor(state, layer)).map(Number).filter((led) => !keep.has(led));
  const actions: WorkbenchAction[] = [{ type: "draftReset", layer }];
  if (cells.length) actions.push({ type: "paint", cells: [...cells], layer });
  if (gone.length) actions.push({ type: "erase", ledIds: gone, layer });
  return actions;
}

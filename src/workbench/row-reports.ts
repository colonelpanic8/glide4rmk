// Plain-data reports for a layer, a combo and a behavior (macro, tap pattern,
// fork, tap-hold profile), mirroring key-report.ts (ADR 0041, todo 25): what
// it holds, what it uses and where it is used, read from the reference graph
// and usage analysis (workbench/usage.ts, workbench/behavior-rows.ts). Read-
// only; screens word them in either voice, show their layout-file fragment
// (row-reports-file.ts) or show them as JSON. Pure.

import type { ComboDefinition, Fork, KeyAction, MacroOp, MatrixPosition, Morse, MorseProfile } from "../model/action-types";
import { attributedEdges, buildGraph, keyActionIsBound, type BehaviorUse, type Ref } from "../domain";
import { labelAt, type BehaviorKind } from "../model/behavior-labels";
import { comboGroups, comboIsActions, comboOutput, groupLayers } from "../model/combos";
import { holdTriggersOf } from "../model/hold-triggers";
import { keyForks } from "../model/key-behavior";
import { layerName } from "../model/layer-names";
import { decodeMacros, macroActions, macroPreview, type MacroStep } from "../model/macros";
import { emptyCombo, emptyFork, emptyMorse, emptyMorseProfile } from "../model/slots";
import { behaviorOf, holdTriggerPositionsOf, layerMetadataOf, macroOpsOf, morseProfilesOf } from "../model/wanted";
import type { WorkbenchState } from "../model/workbench-state";
import { behaviorRows, ownBehaviorName } from "./behavior-rows";
import type { UsedBehavior } from "./key-report";
import { lightingDraftFor } from "./lighting-drafts";
import { analyzeUsage, usageInputOf, type SiteRef } from "./usage";

export type RowReportState = Pick<WorkbenchState, "want" | "labels">;

/** One place that activates a layer or uses a behavior, structured so a screen
 *  can name keys by board address and combos/forks by label. */
export type ReportSite =
  | { kind: "cell"; layer: number; row: number; col: number; action: KeyAction; label: string }
  | { kind: "combo"; index: number; name: string | null; label: string }
  | { kind: "fork"; index: number; name: string | null; label: string }
  | { kind: "other"; label: string };

/** Something a behavior refers to: another behavior or a layer, named. */
export type BehaviorRefItem =
  | { kind: "behavior"; behaviorKind: BehaviorKind; index: number; name: string | null }
  | { kind: "layer"; index: number; name: string };

export interface LayerReport {
  index: number;
  name: string;
  isDefault: boolean;
  reachable: boolean;
  boundKeys: number;
  transparentKeys: number;
  totalKeys: number;
  /** Keys, combos, forks or encoders that turn this layer on. */
  activators: ReportSite[];
  /** Other layers turned on by keys on this layer. */
  layersReached: Array<{ index: number; name: string }>;
  /** Distinct behaviors used by keys on this layer. */
  behaviors: UsedBehavior[];
  /** Combos active on this layer (grouped when stored once per layer). */
  combos: Array<{ index: number; slots: number[]; name: string | null; combo: ComboDefinition }>;
  /** Keys on this layer with a stored per-key light. */
  lights: number;
}

export interface ComboReport {
  /** The combo's leading slot. */
  index: number;
  /** Every slot this combo occupies (one per layer when stored as copies). */
  slots: number[];
  name: string | null;
  match: "positions" | "actions";
  positions: MatrixPosition[];
  actions: KeyAction[];
  output: KeyAction;
  /** Layers this combo works on; null when it works on every layer. */
  layers: Array<{ index: number; name: string }> | null;
  /** Keyboard-wide combo chord window in milliseconds, when reported. */
  timeoutMs: number | null;
  /** Behaviors used by this combo's output. */
  behaviors: UsedBehavior[];
  /** Layers activated by this combo's output. */
  layersTarget: Array<{ index: number; name: string }>;
  /** For action-triggered combos: trigger actions not bound on any layer. */
  unboundTriggers: number;
  combo: ComboDefinition;
}

interface BehaviorReportBase {
  index: number;
  name: string | null;
  description: string;
  uses: number | null;
  use: BehaviorUse;
  usedBy: ReportSite[];
  refersTo: BehaviorRefItem[];
}

export type BehaviorReport =
  | (BehaviorReportBase & { kind: "macros"; preview: string; steps: MacroStep[]; ops: MacroOp[] })
  | (BehaviorReportBase & { kind: "morse"; morse: Morse })
  | (BehaviorReportBase & { kind: "forks"; fork: Fork; triggerBound: boolean })
  | (BehaviorReportBase & { kind: "profiles"; profile: MorseProfile; holdTriggers: MatrixPosition[] });

const labelName = (label: { name: string } | undefined) => label?.name || null;

function toReportSite(site: SiteRef, state: RowReportState, cols: number): ReportSite {
  const { target, label } = site;
  if (!target) return { kind: "other", label };
  if (target.kind === "cell") {
    const action = state.want.layers[target.layer]?.[target.row * cols + target.col] ?? "No";
    return { kind: "cell", layer: target.layer, row: target.row, col: target.col, action, label };
  }
  if (target.kind === "combo") {
    return { kind: "combo", index: target.index, name: labelName(labelAt(state.labels, "combos", target.index)), label };
  }
  return { kind: "fork", index: target.index, name: labelName(labelAt(state.labels, "forks", target.index)), label };
}

function collectUsedBehaviors(state: RowReportState, refs: readonly Ref[], actionsForForks: readonly KeyAction[]): UsedBehavior[] {
  const { morse, forks } = state.want;
  const profiles = morseProfilesOf(state);
  const seen = new Set<string>();
  const out: UsedBehavior[] = [];
  const add = (key: string, item: UsedBehavior) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(item);
  };
  for (const ref of refs) {
    if (ref.kind === "morse" && morse[ref.index]) {
      add(`morse:${ref.index}`, { kind: "morse", index: ref.index, name: labelName(labelAt(state.labels, "morse", ref.index)), morse: morse[ref.index] });
    } else if (ref.kind === "macro") {
      add(`macro:${ref.index}`, { kind: "macro", index: ref.index, name: labelName(labelAt(state.labels, "macros", ref.index)) });
    } else if (ref.kind === "profile") {
      const entry = profiles.find((candidate) => candidate.index === ref.index);
      add(`profile:${ref.index}`, { kind: "profile", index: ref.index, name: entry?.name || null, profile: entry?.profile ?? null });
    }
  }
  for (const action of actionsForForks) {
    for (const index of keyForks(action, forks)) {
      add(`fork:${index}`, { kind: "fork", index, name: labelName(labelAt(state.labels, "forks", index)), fork: forks[index] });
    }
  }
  return out;
}

function buildStateGraph(state: RowReportState, cols: number) {
  const macroOps = macroOpsOf(state);
  const decoded = decodeMacros(macroOps);
  return buildGraph({
    layers: state.want.layers,
    cols,
    combos: state.want.combos,
    morse: state.want.morse,
    forks: state.want.forks,
    macroCount: decoded.length,
    macroActions: decoded.map(macroActions),
    profileSlots: morseProfilesOf(state).map((entry) => entry.index),
    encoders: state.want.encoders,
  });
}

export function buildLayerReport(state: RowReportState, cols: number, layer: number): LayerReport {
  const meta = layerMetadataOf(state);
  const cells = state.want.layers[layer] ?? [];
  const usage = analyzeUsage(usageInputOf(state.want, cols));
  const layerUsage = usage.layers[layer];
  const attributed = attributedEdges(buildStateGraph(state, cols));
  const ownEdges = attributed.filter((entry) => entry.owner.kind === "cell" && entry.owner.layer === layer && !entry.trigger);

  const reachedSet = new Set<number>();
  for (const entry of ownEdges) {
    if (entry.edge.kind === "activates" && entry.edge.to.kind === "layer" && entry.edge.to.index !== layer) {
      reachedSet.add(entry.edge.to.index);
    }
  }
  const layersReached = [...reachedSet]
    .sort((a, b) => a - b)
    .map((index) => ({ index, name: layerName(meta, index) }));

  const behaviors = collectUsedBehaviors(
    state,
    ownEdges.map((entry) => entry.edge.to),
    cells,
  );

  const combos = comboGroups(state.want.combos).flatMap((slots) => {
    const active = groupLayers(state.want.combos, slots);
    if (active !== undefined && !active.includes(layer)) return [];
    const index = slots[0];
    return [{ index, slots, name: labelName(labelAt(state.labels, "combos", index)), combo: state.want.combos[index] }];
  });

  const isDefault = layer === state.want.defaultLayer;
  return {
    index: layer,
    name: layerName(meta, layer),
    isDefault,
    reachable: layerUsage?.reachable ?? isDefault,
    boundKeys: layerUsage?.boundKeys ?? cells.filter(keyActionIsBound).length,
    transparentKeys: cells.filter((action) => action === "Transparent").length,
    totalKeys: cells.length,
    activators: (layerUsage?.activatorSites ?? []).map((site) => toReportSite(site, state, cols)),
    layersReached,
    behaviors,
    combos,
    lights: Object.keys(lightingDraftFor(state, layer)).length,
  };
}

export function buildComboReport(state: RowReportState, cols: number, slot: number): ComboReport {
  const meta = layerMetadataOf(state);
  const slots = comboGroups(state.want.combos).find((group) => group.includes(slot)) ?? [slot];
  const index = slots[0];
  const combo = state.want.combos[index] ?? emptyCombo();
  const output = comboOutput(combo);
  const active = groupLayers(state.want.combos, slots);
  const usage = analyzeUsage(usageInputOf(state.want, cols));
  const attributed = attributedEdges(buildStateGraph(state, cols));
  const ownEdges = attributed.filter((entry) => entry.owner.kind === "combo" && slots.includes(entry.owner.index) && !entry.trigger);

  const targetSet = new Set<number>();
  for (const entry of ownEdges) {
    if (entry.edge.kind === "activates" && entry.edge.to.kind === "layer") targetSet.add(entry.edge.to.index);
  }
  const layersTarget = [...targetSet]
    .sort((a, b) => a - b)
    .map((layerIndex) => ({ index: layerIndex, name: layerName(meta, layerIndex) }));

  return {
    index,
    slots,
    name: labelName(labelAt(state.labels, "combos", index)),
    match: comboIsActions(combo) ? "actions" : "positions",
    positions: comboIsActions(combo) ? [] : combo.Positions.positions,
    actions: comboIsActions(combo) ? combo.Actions.actions : [],
    output,
    layers: active === undefined ? null : active.map((layerIndex) => ({ index: layerIndex, name: layerName(meta, layerIndex) })),
    timeoutMs: behaviorOf(state)?.combo_timeout_ms ?? null,
    behaviors: collectUsedBehaviors(state, ownEdges.map((entry) => entry.edge.to), [output]),
    layersTarget,
    unboundTriggers: usage.combos[index]?.unboundTriggers ?? 0,
    combo,
  };
}

export function buildBehaviorReport(state: RowReportState, cols: number, kind: BehaviorKind, index: number): BehaviorReport {
  const meta = layerMetadataOf(state);
  const macroOps = macroOpsOf(state);
  const profiles = morseProfilesOf(state);
  const usage = analyzeUsage(usageInputOf(state.want, cols));
  const rowsInput = {
    usage,
    macroOps,
    morse: state.want.morse,
    forks: state.want.forks,
    profiles,
    labels: state.labels,
  };
  const row = behaviorRows(kind, rowsInput).find((candidate) => candidate.index === index);
  const base: BehaviorReportBase = {
    index,
    name: row?.ownName ?? ownBehaviorName(kind, index, rowsInput),
    description: row?.description ?? labelAt(state.labels, kind, index)?.description ?? "",
    uses: row ? row.uses : kind === "forks" ? null : 0,
    use: row?.use ?? (kind === "forks" ? "used" : "unused"),
    usedBy: (row?.places ?? []).map((site) => toReportSite(site, state, cols)),
    refersTo: (row?.refersTo ?? []).map((thing): BehaviorRefItem =>
      "behavior" in thing
        ? {
            kind: "behavior",
            behaviorKind: thing.behavior.kind,
            index: thing.behavior.slot,
            name: ownBehaviorName(thing.behavior.kind, thing.behavior.slot, rowsInput),
          }
        : { kind: "layer", index: thing.layer, name: layerName(meta, thing.layer) },
    ),
  };

  if (kind === "macros") {
    const ops = macroOps[index] ?? [];
    const decoded = decodeMacros([ops])[0];
    return { ...base, kind, preview: macroPreview(decoded), steps: decoded.steps, ops };
  }
  if (kind === "morse") {
    return { ...base, kind, morse: state.want.morse[index] ?? emptyMorse() };
  }
  if (kind === "forks") {
    const forkUsage = usage.forks.find((one) => one.index === index);
    return { ...base, kind, fork: state.want.forks[index] ?? emptyFork(), triggerBound: forkUsage?.triggerBound ?? true };
  }
  const entry = profiles.find((candidate) => candidate.index === index);
  return {
    ...base,
    kind,
    profile: entry?.profile ?? emptyMorseProfile(),
    holdTriggers: holdTriggersOf(holdTriggerPositionsOf(state), index),
  };
}

/** Any row report as formatted JSON, carrying the wire values. */
export function rowReportJson(report: LayerReport | ComboReport | BehaviorReport): string {
  return JSON.stringify(report, null, 2);
}

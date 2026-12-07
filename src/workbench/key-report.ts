// Everything about one key on one layer, for its Key details window (ADR 0041,
// GLIDE's "Show details"): what it does, the behaviors it uses, the combos it
// is part of, the keys that reach its layer, its light. Plain data, read-only;
// the window words it in either voice and shows it as the layout file writes it
// or as JSON. Who refers to what comes from the reference graph (src/domain).

import type { ComboDefinition, Fork, KeyAction, LightingOverlayCell, Morse, MorseProfileEntry } from "../vendor/rynk-wasm/rynk_wasm";
import { activators, attributedEdges, buildGraph, cellRef, sameRef, type Ref } from "../domain";
import { comboHasKey, comboIsEmpty, comboLayers } from "../model/combos";
import { keyForks, keyTiming, type KeyTiming } from "../model/key-behavior";
import { slotsOf, type KeySlots } from "../model/key-slots";
import { labelAt } from "../model/behavior-labels";
import { layerName } from "../model/layer-names";
import type { WorkbenchState } from "../model/workbench-state";
import { lightingDraftFor } from "./lighting-drafts";
import { layerMetadataOf, macroOpsOf, morseProfilesOf, timingInputOf } from "../model/wanted";

/** Which key: a layer, a matrix cell, and the board's names for it. */
export interface KeyPlace {
  layer: number;
  row: number;
  col: number;
  /** The board's support-friendly address (RH-C1R3), when it has one. */
  address?: string;
  /** Its LED, when the key has one. */
  led?: number;
}

/** A behavior the key uses, by kind and slot, with its own name when it has one. */
export type UsedBehavior =
  | { kind: "morse"; index: number; name: string | null; morse: Morse }
  | { kind: "macro"; index: number; name: string | null }
  | { kind: "profile"; index: number; name: string | null; profile: MorseProfileEntry["profile"] | null }
  | { kind: "fork"; index: number; name: string | null; fork: Fork };

export interface KeyReport {
  layer: { index: number; name: string };
  row: number;
  col: number;
  /** The cell's place in its layer: row × columns + column. */
  offset: number;
  address: string | null;
  action: KeyAction;
  slots: KeySlots;
  /** Its tap-hold or tap-pattern timing, when it has one. */
  timing: KeyTiming | null;
  /** Layers the key turns on or off, directly or through a tap pattern. */
  layers: number[];
  behaviors: UsedBehavior[];
  combos: Array<{ index: number; combo: ComboDefinition }>;
  /** The keys and combos that turn this key's layer on (none for the default layer). */
  reachedFrom: Array<{ layer: number; row: number; col: number; action: KeyAction } | { combo: number }>;
  /** Its light on this layer, as the draft has it; null without an LED or a light. */
  light: LightingOverlayCell | null;
}

type ReportState = Pick<WorkbenchState, "want" | "labels">;

const name = (label: { name: string } | undefined) => label?.name || null;

export function buildKeyReport(state: ReportState, cols: number, place: KeyPlace): KeyReport {
  const offset = place.row * cols + place.col;
  const { layers: keys, combos: comboTable, morse, forks, defaultLayer } = state.want;
  const morseProfiles = morseProfilesOf(state);
  const action = keys[place.layer]?.[offset] ?? "No";
  const graph = buildGraph({
    layers: keys,
    cols,
    combos: comboTable,
    morse: morse,
    forks: forks,
    macroCount: macroOpsOf(state).length,
    profileSlots: morseProfiles.map((entry) => entry.index),
  });
  const attributed = attributedEdges(graph);
  const own = cellRef(place.layer, offset);
  const targets = attributed.filter((entry) => sameRef(entry.owner, own)).map((entry) => entry.edge.to);

  const seen = new Set<string>();
  const once = (ref: Ref) => {
    const key = ref.kind === "cell" ? "" : `${ref.kind}:${ref.index}`;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const layers: number[] = [];
  const behaviors: UsedBehavior[] = [];
  for (const ref of targets) {
    if (!once(ref) || ref.kind === "cell") continue;
    if (ref.kind === "layer") layers.push(ref.index);
    else if (ref.kind === "morse" && morse[ref.index]) behaviors.push({ kind: "morse", index: ref.index, name: name(labelAt(state.labels, "morse", ref.index)), morse: morse[ref.index] });
    else if (ref.kind === "macro") behaviors.push({ kind: "macro", index: ref.index, name: name(labelAt(state.labels, "macros", ref.index)) });
    else if (ref.kind === "profile") {
      const entry = morseProfiles.find((candidate) => candidate.index === ref.index);
      behaviors.push({ kind: "profile", index: ref.index, name: entry?.name || null, profile: entry?.profile ?? null });
    }
  }
  for (const index of keyForks(action, forks)) {
    behaviors.push({ kind: "fork", index, name: name(labelAt(state.labels, "forks", index)), fork: forks[index] });
  }

  const combos = comboTable.flatMap((combo, index) => {
    if (comboIsEmpty(combo) || !comboHasKey(combo, { row: place.row, col: place.col }, action)) return [];
    const on = comboLayers(combo);
    return on === undefined || on.includes(place.layer) ? [{ index, combo }] : [];
  });

  const reachedFrom: KeyReport["reachedFrom"] = [];
  if (place.layer !== defaultLayer) {
    const where = new Set<string>();
    for (const entry of activators(attributed).get(place.layer) ?? []) {
      const owner = entry.owner;
      const key = owner.kind === "cell" ? `cell:${owner.layer}:${owner.offset}` : `${owner.kind}:${owner.index}`;
      if (where.has(key)) continue;
      where.add(key);
      if (owner.kind === "cell") {
        reachedFrom.push({ layer: owner.layer, row: Math.floor(owner.offset / cols), col: owner.offset % cols, action: keys[owner.layer][owner.offset] });
      } else if (owner.kind === "combo") reachedFrom.push({ combo: owner.index });
    }
  }

  return {
    layer: { index: place.layer, name: layerName(layerMetadataOf(state), place.layer) },
    row: place.row,
    col: place.col,
    offset,
    address: place.address ?? null,
    action,
    slots: slotsOf(action, morse),
    timing: keyTiming(action, timingInputOf(state)),
    layers,
    behaviors,
    combos,
    reachedFrom,
    light: place.led === undefined ? null : (lightingDraftFor(state, place.layer)[place.led] ?? null),
  };
}

/** The report as JSON: the wire values (Rynk's), for support or a note. */
export function keyReportJson(report: KeyReport): string {
  return JSON.stringify(report, null, 2);
}

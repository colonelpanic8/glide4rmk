// Read-only resolution of what the device is currently showing, computed
// client-side from the last-known state. GetLayerState supplies every layer
// participating in resolution, so bindings and ActiveStack lighting can use
// the same complete set as the firmware.

import type { KeyAction } from "../action-types";
import type { BatteryStatus, DeviceReports } from "../device-state";
import type {
  LightingConditionalSceneCell,
  LightingEffect,
  LightingLayerPolicy,
  LightingOverlayCell,
  LightingOutputModeState,
  LightingSceneCell,
} from "../lighting-types";
import type { RuntimeLightingRule } from "../../session/types";
import { conditionalRuleMatches, runtimeConditionalRuleMatches } from "./firmware-rules";

export type LitSource =
  | "overlay"
  | "runtime-effective"
  | "runtime-active"
  | "runtime-default"
  | "compiled-effective"
  | "compiled-active"
  | "compiled-default"
  | "conditional"
  | "rule"
  | "output-mode"
  | "background";

export interface LitCell {
  effect: LightingEffect;
  source: LitSource;
}

function contributingLayers(
  activeLayers: number[],
  defaultLayer: number,
  policy: LightingLayerPolicy | null,
): number[] {
  const active = [...new Set([defaultLayer, ...activeLayers])].sort((a, b) => a - b);
  const effective = active.at(-1) ?? defaultLayer;
  if (policy !== "ActiveStack") return [effective];

  // This deliberately mirrors RMK's LayerScenes iterator: default first,
  // every other active layer in ascending precedence, effective last. A
  // non-zero default therefore must not be sorted among the active layers.
  return [
    defaultLayer,
    ...active.filter((layer) => layer !== defaultLayer && layer !== effective),
    ...(effective === defaultLayer ? [] : [effective]),
  ];
}

/** The keyboard's own condition rules (the editable table) and the reports
 *  they can test. A rule on something not reported here (for instance a bond
 *  table, or maintenance/split state on firmware that lacks the query) does
 *  not match: the host cannot see it. */
export interface RuleTable {
  rules: readonly RuntimeLightingRule[];
  connection: DeviceReports["connection"];
  indicators: DeviceReports["ledIndicator"];
  /** Whether the firmware's effects are rendering (their value is not 0); null when it has none. */
  effectsEnabled: boolean | null;
  /** Live maintenance state, when reported; null or absent when unknown. */
  maintenanceMode?: DeviceReports["maintenanceMode"];
  /** Live automatic split-selector state, when reported; null or absent when unknown. */
  splitTransport?: DeviceReports["splitTransport"];
}

/**
 * Per-LED composite of the addressable (non-background) lighting the device
 * should show: compiled scenes < runtime scene overrides < applied overlay <
 * the compiled condition rules < the editable ones (`table`), in the order the
 * firmware composes them. Each scene source chooses EffectiveOnly or ActiveStack.
 */
export function compositeScenes(
  compiledScenes: LightingSceneCell[],
  scenes: LightingSceneCell[],
  overlay: Record<number, LightingOverlayCell>,
  activeLayers: number[],
  defaultLayer: number,
  compiledPolicy: LightingLayerPolicy | null,
  runtimePolicy: LightingLayerPolicy | null,
  conditionalScenes: LightingConditionalSceneCell[] = [],
  batteries: ReadonlyMap<number, BatteryStatus> = new Map(),
  outputMode: LightingOutputModeState | null = null,
  table: RuleTable | null = null,
): Map<number, LitCell> {
  const out = new Map<number, LitCell>();

  const applySource = (
    cells: LightingSceneCell[],
    policy: LightingLayerPolicy | null,
    source: "compiled" | "runtime",
  ) => {
    const layers = contributingLayers(activeLayers, defaultLayer, policy);
    const effectiveLayer = Math.max(defaultLayer, ...activeLayers);
    for (const layer of layers) {
      const suffix =
        layer === effectiveLayer ? "effective" : layer === defaultLayer ? "default" : "active";
      for (const cell of cells)
        if (cell.layer === layer)
          out.set(cell.led_id, {
            effect: cell.effect,
            source: `${source}-${suffix}`,
          });
    }
  };

  applySource(compiledScenes, compiledPolicy, "compiled");
  applySource(scenes, runtimePolicy, "runtime");
  for (const cell of Object.values(overlay))
    out.set(cell.led_id, { effect: cell.effect, source: "overlay" });
  const preview = {
    activeLayers: new Set([defaultLayer, ...activeLayers]),
    batteries,
    outputMode: outputMode?.mode,
    connection: table?.connection ?? undefined,
    indicators: table?.indicators ?? undefined,
    effectsEnabled: table?.effectsEnabled ?? undefined,
    maintenanceUnlocked: table?.maintenanceMode?.enabled,
    splitTransport: table?.splitTransport ?? undefined,
  };
  for (const cell of conditionalScenes) {
    if (conditionalRuleMatches(cell, preview)) out.set(cell.led_id, { effect: cell.effect, source: "conditional" });
  }
  for (const rule of table?.rules ?? []) {
    if (runtimeConditionalRuleMatches(rule, preview)) out.set(rule.cell.led_id, { effect: rule.cell.effect, source: "rule" });
  }
  if (outputMode?.wake_active && outputMode.indicator) {
    const effect =
      outputMode.mode === "AlwaysOn"
        ? outputMode.indicator.always_on
        : outputMode.mode === "AlwaysOff"
          ? outputMode.indicator.always_off
          : outputMode.indicator.powered_only;
    out.set(outputMode.indicator.led_id, { effect, source: "output-mode" });
  }
  return out;
}

/**
 * The binding a key resolves to right now. RMK walks every active layer from
 * the highest index down and Transparent continues through that active set.
 */
export function effectiveAction(
  layers: KeyAction[][],
  activeLayers: number[],
  defaultLayer: number,
  index: number,
): KeyAction {
  const active = [...new Set([defaultLayer, ...activeLayers])].sort((a, b) => b - a);
  for (const layer of active) {
    const action = layers[layer]?.[index];
    if (action !== undefined && action !== "Transparent") return action;
  }
  return "No";
}

/** One source lighting a key, as "Why is this key lit?" lists it (ADR 0068). */
export type KeySource =
  /** The editable condition rules on this key: `count` of them. */
  | { kind: "status"; count: number }
  /** Condition rules compiled into the firmware on this key. */
  | { kind: "builtInStatus"; count: number }
  /** A try-out light (the overlay), until a restart. */
  | { kind: "tryOut"; effect: LightingEffect }
  /** The key's stored light on the layer. */
  | { kind: "layer"; layer: number; effect: LightingEffect }
  /** The firmware's own light for the key on the layer. */
  | { kind: "builtInLayer"; layer: number; effect: LightingEffect }
  /** The effect, under every key's own light. */
  | { kind: "effect" }
  /** The background, under everything. */
  | { kind: "background" };

export interface KeySourceParts {
  rules: readonly Pick<RuntimeLightingRule, "cell">[];
  builtInRules: readonly Pick<LightingConditionalSceneCell, "led_id">[];
  overlay: Readonly<Record<number, Pick<LightingOverlayCell, "effect">>>;
  scenes: readonly LightingSceneCell[];
  compiledScenes: readonly LightingSceneCell[];
  /** The effect is rendering (its value is not 0). */
  effectOn: boolean;
  backgroundOn: boolean;
}

/** What lights the key on `led` with `layer` shown, top first: each source
 *  covers the ones below it (the order `compositeScenes` composes them in).
 *  A status light shows only while its condition holds; the rest always. */
export function keySources(led: number, layer: number, parts: KeySourceParts): KeySource[] {
  const out: KeySource[] = [];
  const rules = parts.rules.filter((rule) => rule.cell.led_id === led).length;
  if (rules > 0) out.push({ kind: "status", count: rules });
  const builtIn = parts.builtInRules.filter((cell) => cell.led_id === led).length;
  if (builtIn > 0) out.push({ kind: "builtInStatus", count: builtIn });
  const tried = parts.overlay[led];
  if (tried) out.push({ kind: "tryOut", effect: tried.effect });
  const stored = parts.scenes.find((cell) => cell.layer === layer && cell.led_id === led);
  if (stored) out.push({ kind: "layer", layer, effect: stored.effect });
  const compiled = parts.compiledScenes.find((cell) => cell.layer === layer && cell.led_id === led);
  if (compiled) out.push({ kind: "builtInLayer", layer, effect: compiled.effect });
  if (parts.effectOn) out.push({ kind: "effect" });
  if (parts.backgroundOn) out.push({ kind: "background" });
  return out;
}

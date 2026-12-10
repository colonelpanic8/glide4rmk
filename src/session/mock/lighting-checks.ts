// What the simulated firmware advertises and accepts for its lighting: the
// capability record from the board's spec, which surfaces it has (the rest
// answer "unsupported"), and the per-cell bounds of scenes, rules and extension
// selections (as handlers/lighting.rs checks them).

import type {
  LightingCapabilities,
  LightingCompiledSceneStatus,
  LightingConditionalSceneCell,
  LightingConditionalSceneStatus,
  LightingExtensionState,
  LightingLayerPolicy,
  LightingLedId,
  LightingOutputModeState,
  LightingSceneCell,
  LightingSceneStatus,
  LightingSceneStyleStatus,
} from "../../vendor/rynk-wasm/rynk_wasm";
import type { RuntimeLightingRule } from "../types";
import {
  COMPILED_CONDITIONAL_SCENES,
  COMPILED_LAYER_SCENES,
  EXTENSION_EFFECTS,
  EXTENSION_LAYERING,
  LAYER_SCENES,
  OUTPUT_MODE,
  RUNTIME_CONDITIONAL_SCENES,
  RUNTIME_CONNECTION_CONDITIONS,
  RUNTIME_EFFECTS_CONDITIONS,
  RUNTIME_LAYER_INDICATOR_CONDITIONS,
  RULES,
} from "../lighting-features";
import type { BoardSpec, ExtensionParamSpec } from "./spec";
import { unsupported } from "../unsupported";

/** Scene cells per page and per replacement chunk. */
export const SCENE_CHUNK_CAPACITY = 16;

/** The board's spec and the LEDs its topology has. */
export interface Firmware {
  spec: BoardSpec;
  knownLeds: ReadonlySet<LightingLedId>;
}

export function lightingCapabilities(firmware: Firmware): LightingCapabilities {
  const topology = firmware.spec.topology;
  const outputs = new Set(topology.routes.map((route) => `${route.node}/${route.output}`));
  return {
    topology_revision: topology.revision,
    logical_key_count: topology.keys.length,
    physical_key_count: topology.physicalKeys.length,
    led_count: topology.leds.length,
    zone_count: topology.zones.length,
    zone_membership_count: topology.zoneMemberships.length,
    output_count: outputs.size,
    route_count: topology.routes.length,
    overlay_capacity: topology.leds.length,
    page_capacity: 32,
    overlay_chunk_capacity: 16,
    features:
      ((firmware.spec.sceneCapacity ?? 0) > 0 ? LAYER_SCENES : 0) |
      (firmware.spec.compiledScenes !== undefined ? COMPILED_LAYER_SCENES : 0) |
      (firmware.spec.conditionalScenes !== undefined || firmware.spec.lightingControls !== undefined
        ? COMPILED_CONDITIONAL_SCENES
        : 0) |
      (firmware.spec.lightingOutputMode !== undefined ? OUTPUT_MODE : 0) |
      (firmware.spec.extensionEffects !== undefined ? EXTENSION_EFFECTS : 0) |
      (firmware.spec.extensionEffects?.overlay !== undefined ? EXTENSION_LAYERING : 0) |
      ((firmware.spec.runtimeConditionalCapacity ?? 0) > 0 ? RUNTIME_CONDITIONAL_SCENES : 0) |
      ((firmware.spec.runtimeConditionalCapacity ?? 0) > 0 && firmware.spec.runtimeConditionalPredicates
        ? RUNTIME_CONNECTION_CONDITIONS |
          RUNTIME_EFFECTS_CONDITIONS |
          RUNTIME_LAYER_INDICATOR_CONDITIONS |
          RULES
        : 0),
    effects: 0b111, // solid | blink | breathe
  };
}

export function checkExtensionState(
  pack: NonNullable<BoardSpec["extensionEffects"]>,
  state: LightingExtensionState,
): void {
  if (!Number.isInteger(state.effect) || state.effect < 0 || state.effect >= pack.effects.length) {
    throw new Error(`extension effect ${state.effect} out of range`);
  }
  if (
    !Number.isInteger(state.palette) ||
    state.palette < 0 ||
    state.palette >= pack.palettes.length
  ) {
    throw new Error(`extension palette ${state.palette} out of range`);
  }
  for (const [name, value] of [
    ["value", state.value],
    ["speed", state.speed],
  ] as const) {
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new Error(`extension ${name} ${value} is not a u8`);
    }
  }
}

/** The extended cell's own bounds, on top of the base cell's. Firmware that
 *  does not advertise the extended encoding cannot store these predicates,
 *  and silently dropping them would leave the rule matching unconditionally,
 *  so this rejects instead — with the live backend's wording, since this is a
 *  document the user can fix rather than a missing command. */
export function checkExtendedConditionalCell(
  firmware: Firmware,
  cell: RuntimeLightingRule,
  index: number,
): void {
  checkConditionalCell(firmware, cell.cell);
  const gated =
    cell.connection !== undefined ||
    cell.effects !== undefined ||
    cell.layers !== undefined ||
    cell.indicators !== undefined ||
    cell.maintenance !== undefined ||
    cell.split_transport !== undefined ||
    (cell.unknown_predicates?.length ?? 0) > 0;
  if (gated && !firmware.spec.runtimeConditionalPredicates) {
    throw new Error(
      `rule ${index + 1} names a tagged condition, ` +
        `which this firmware cannot store; update the firmware or remove the condition`,
    );
  }
  if (cell.layers !== undefined && layersOverlap(cell.layers.active, cell.layers.inactive)) {
    throw new Error(`rule ${index + 1} wants a layer both active and inactive`);
  }
  const { ble_enabled, num_ble_profiles } = firmware.spec.capabilities;
  for (const [label, slot] of [["profile", cell.connection?.profile], ["bonded slot", cell.connection?.bonded?.slot]] as const) {
    if (slot === undefined) continue;
    if (!Number.isInteger(slot) || slot < 0) throw new Error(`${label} ${slot} is not a slot number`);
    // As the firmware does (InvalidRequest): no rule for a profile past the last one.
    if (ble_enabled && slot >= num_ble_profiles) throw new Error(`rule ${index + 1} names Bluetooth ${label} ${slot}, and this keyboard has ${num_ble_profiles} profiles`);
  }
}

/** The firmware's per-cell bounds (handlers/lighting.rs): a real LED, a layer
 *  inside the keymap, a battery node that some output actually reports for,
 *  and sane percentage bounds. */
export function checkConditionalCell(firmware: Firmware, cell: LightingConditionalSceneCell): void {
  if (!firmware.knownLeds.has(cell.led_id)) throw new Error(`unknown LED ${cell.led_id}`);
  const { layer, battery } = cell.conditions;
  if (layer !== undefined) {
    const { num_layers } = firmware.spec.capabilities;
    if (!Number.isInteger(layer.layer) || layer.layer < 0 || layer.layer >= num_layers) {
      throw new Error(`layer ${layer.layer} out of range`);
    }
  }
  if (battery !== undefined) {
    const nodes = new Set(firmware.spec.topology.routes.map((route) => route.node));
    if (!nodes.has(battery.node)) throw new Error(`unknown lighting node ${battery.node}`);
    for (const level of [battery.min_level, battery.max_level]) {
      if (level !== undefined && (!Number.isInteger(level) || level < 0 || level > 100)) {
        throw new Error(`battery level ${level} is not a percentage`);
      }
    }
    if (
      battery.min_level !== undefined &&
      battery.max_level !== undefined &&
      battery.min_level > battery.max_level
    ) {
      throw new Error(
        `battery range ${battery.min_level}..${battery.max_level} is inverted`,
      );
    }
  }
}

export function checkSceneCell(firmware: Firmware, cell: LightingSceneCell): void {
  const { num_layers } = firmware.spec.capabilities;
  if (!Number.isInteger(cell.layer) || cell.layer < 0 || cell.layer >= num_layers) {
    throw new Error(`layer ${cell.layer} out of range`);
  }
  if (!firmware.knownLeds.has(cell.led_id)) throw new Error(`unknown LED ${cell.led_id}`);
}

export function requireExtensionEffects(spec: BoardSpec): NonNullable<BoardSpec["extensionEffects"]> {
  const pack = spec.extensionEffects;
  if (pack === undefined) {
    throw unsupported("extension effects");
  }
  return pack;
}

/** The declared parameters of one effect, or [] when it declares none.
 *  Rejects when this simulated firmware has no parameter surface at all. */
export function effectParamSpecs(spec: BoardSpec, effect: number): ExtensionParamSpec[] {
  const pack = requireExtensionEffects(spec);
  if (pack.params === undefined) {
    throw unsupported("extension effect parameters");
  }
  if (!Number.isInteger(effect) || effect < 0 || effect >= pack.effects.length) {
    throw new Error(`extension effect ${effect} out of range`);
  }
  return pack.params[effect] ?? [];
}

export function requireScenes(spec: BoardSpec): void {
  if ((spec.sceneCapacity ?? 0) === 0) {
    throw unsupported("on-device layer scenes");
  }
}

export function requireCompiledScenes(spec: BoardSpec): void {
  if (spec.compiledScenes === undefined) {
    throw unsupported("compiled layer-scene readback");
  }
}

/** One text for one light, whatever order its fields were written in, as the firmware compares them. */
export const sameLight = (effect: unknown): string =>
  JSON.stringify(effect, (_, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value,
  );

/** Distinct lights used across scene cells. */
export const distinctLightCount = (cells: Iterable<Pick<LightingSceneCell, "effect">>): number => {
  const seen = new Set<string>();
  for (const cell of cells) seen.add(sameLight(cell.effect));
  return seen.size;
};

export function sceneStatusOf(spec: BoardSpec, revision: number, sceneLen: number, policy: LightingLayerPolicy): LightingSceneStatus {
  requireScenes(spec);
  return {
    revision,
    capacity: spec.sceneCapacity!,
    scene_len: sceneLen,
    policy,
    chunk_capacity: SCENE_CHUNK_CAPACITY,
  };
}

export function sceneStyleStatusOf(
  spec: BoardSpec,
  revision: number,
  cells: Iterable<Pick<LightingSceneCell, "effect">>,
): LightingSceneStyleStatus {
  requireScenes(spec);
  const capacity = spec.sceneEffectCapacity;
  if (capacity === undefined) throw unsupported("scene style pool status");
  return { revision, capacity, style_len: distinctLightCount(cells) };
}

export function conditionalSceneStatusOf(
  spec: BoardSpec,
  outputMode: LightingOutputModeState | null,
): LightingConditionalSceneStatus {
  requireConditionalScenes(spec);
  const controls = structuredClone(
    spec.lightingControls ?? { output_toggle_user_action: undefined, wake_layers: 0 },
  );
  if (outputMode !== null) controls.wake_layers = outputMode.wake_layers;
  return {
    topology_revision: spec.topology.revision,
    cell_len: spec.conditionalScenes?.length ?? 0,
    chunk_capacity: SCENE_CHUNK_CAPACITY,
    controls,
  };
}

export function compiledSceneStatus(spec: BoardSpec): LightingCompiledSceneStatus {
  requireCompiledScenes(spec);
  return {
    topology_revision: spec.topology.revision,
    scene_len: spec.compiledScenes!.length,
    policy: spec.compiledScenePolicy ?? "EffectiveOnly",
    chunk_capacity: SCENE_CHUNK_CAPACITY,
  };
}

export function requireConditionalScenes(spec: BoardSpec): void {
  if (spec.conditionalScenes === undefined && spec.lightingControls === undefined) {
    throw unsupported("conditional-scene readback");
  }
}

export function requireRuntimeConditional(spec: BoardSpec): void {
  if ((spec.runtimeConditionalCapacity ?? 0) === 0) {
    throw unsupported("runtime conditional scenes");
  }
}

/** Whether two layer masks share a bit; masks are numbers, like `wake_layers`. */
function layersOverlap(active: number, inactive: number): boolean {
  for (let layer = 0; layer < 32; layer++) {
    if (Math.floor(active / 2 ** layer) % 2 === 1 && Math.floor(inactive / 2 ** layer) % 2 === 1) {
      return true;
    }
  }
  return false;
}

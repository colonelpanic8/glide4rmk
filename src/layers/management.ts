import type {
  Action,
  AutoMouseLayerConfig,
  BehaviorOptions,
  ComboDefinition,
  EncoderAction,
  Fork,
  KeyAction,
  LightingConditionalSceneCell,
  LightingSceneCell,
  MacroOp,
  Morse,
  PointingConfig,
} from "../vendor/rynk-wasm/rynk_wasm";
import type { LayerMetadata, RuntimeLightingRule } from "../session/types";
import { mapActionLayers, mapKeyActionLayers } from "../domain";
import { layerName } from "../model/layer-names";
import { EVERY_LAYER } from "../model/combos";

export interface LayerRewriteSnapshot {
  metadata: LayerMetadata[];
  layers: KeyAction[][];
  encoders: EncoderAction[][];
  defaultLayer: number;
  activeLayers: number[];
  combos: ComboDefinition[];
  morse: Morse[];
  forks: Fork[];
  behaviorOptions: BehaviorOptions | null;
  autoMouseLayers: AutoMouseLayerConfig[];
  scenes: LightingSceneCell[];
  runtimeConditionalScenes: RuntimeLightingRule[];
  compiledScenes: LightingSceneCell[];
  compiledConditionalScenes: LightingConditionalSceneCell[];
  wakeLayers: number;
  pointing: PointingConfig | null;
  /** The macro region, one entry per macro; absent when it was not read. */
  macroOps?: MacroOp[][];
}

export interface LayerRewrite extends LayerRewriteSnapshot {
  /** Destination slot -> source slot. Omitted slots are physically cleared. */
  order: number[];
}

export type LayerStructureOperation =
  | { type: "move"; layer: number; to: number }
  | { type: "delete"; layer: number };

const noEncoder = (): EncoderAction => ({ clockwise: "No", counter_clockwise: "No" });

function occupiedPrefix(metadata: LayerMetadata[]): number {
  const count = metadata.findIndex((slot) => !slot.occupied);
  const occupied = count < 0 ? metadata.length : count;
  if (metadata.slice(occupied).some((slot) => slot.occupied)) {
    throw new Error("layer metadata is sparse; compact it before editing layer structure");
  }
  return occupied;
}

/** Where each layer goes: source slot to destination slot. A layer it lacks is gone. */
export type LayerMapping = ReadonlyMap<number, number>;

/** The slot a layer goes to; a layer the mapping lacks is refused, naming `path`. */
export function mapLayer(layer: number, mapping: LayerMapping, path: string): number {
  const mapped = mapping.get(layer);
  if (mapped === undefined) {
    throw new Error(`${path} refers to deleted layer ${layer}`);
  }
  return mapped;
}

function remapAction(action: Action, mapping: LayerMapping, path: string): Action {
  // The domain knows which actions carry a layer; this only says what to do with it.
  return structuredClone(mapActionLayers(action, (layer) => mapLayer(layer, mapping, path)));
}

export function remapKeyAction(
  action: KeyAction,
  mapping: LayerMapping,
  path: string,
): KeyAction {
  return structuredClone(
    mapKeyActionLayers(action, (layer, part) => mapLayer(layer, mapping, part ? `${path} ${part}` : path)),
  );
}

function assertImmutableLayerRefsStayPut(
  snapshot: LayerRewriteSnapshot,
  mapping: LayerMapping,
): void {
  const named = (layer: number) => layerName(snapshot.metadata, layer);
  for (const cell of snapshot.compiledScenes) {
    if (mapLayer(cell.layer, mapping, "compiled lighting scene") !== cell.layer) {
      throw new Error(
        `${named(cell.layer)} is fixed by a compiled lighting scene; this firmware cannot move it losslessly`,
      );
    }
  }
  for (const cell of snapshot.compiledConditionalScenes) {
    const condition = cell.conditions.layer;
    if (
      condition !== undefined &&
      mapLayer(condition.layer, mapping, "compiled lighting condition") !== condition.layer
    ) {
      throw new Error(
        `${named(condition.layer)} is fixed by a compiled lighting condition; this firmware cannot move it losslessly`,
      );
    }
  }
}

/* ---- each part a layer rewrite changes, one at a time ------------------ */
// planLayerRewrite applies these to the whole keyboard; the draft applies them
// to one item to undo or redo a layer change (workbench/draft/layer-change.ts).

export function remapEncoder(encoder: EncoderAction, mapping: LayerMapping, path: string): EncoderAction {
  return {
    clockwise: remapKeyAction(encoder.clockwise, mapping, path),
    counter_clockwise: remapKeyAction(encoder.counter_clockwise, mapping, path),
  };
}

export function remapCombo(
  definition: ComboDefinition,
  mapping: LayerMapping,
  index: number,
): ComboDefinition {
  if ("Actions" in definition) {
    const combo = definition.Actions;
    return {
      Actions: {
        ...combo,
        actions: combo.actions.map((action, actionIndex) =>
          remapKeyAction(action, mapping, `combo ${index} trigger ${actionIndex}`),
        ),
        output: remapKeyAction(combo.output, mapping, `combo ${index} output`),
        layers: remapComboLayers(combo.layers, mapping, index),
      },
    };
  }
  const combo = definition.Positions;
  return {
    Positions: {
      ...combo,
      positions: structuredClone(combo.positions),
      output: remapKeyAction(combo.output, mapping, `combo ${index} output`),
      layers: remapComboLayers(combo.layers, mapping, index),
    },
  };
}

/** A combo's layer mask after the move; every layer it names must survive. */
function remapComboLayers(mask: number, mapping: LayerMapping, index: number): number {
  if (mask >>> 0 === EVERY_LAYER) return EVERY_LAYER;
  let remapped = 0;
  for (let layer = 0; layer < 32; layer += 1) {
    if (((mask >>> layer) & 1) === 0) continue;
    remapped |= 1 << mapLayer(layer, mapping, `combo ${index}`);
  }
  return remapped >>> 0;
}

/** A layer mask after the move; a layer the mapping lacks drops out of it. */
export function remapMask(mask: number, mapping: LayerMapping): number {
  let remapped = 0;
  for (let layer = 0; layer < 32; layer += 1) {
    if ((mask & (1 << layer)) === 0) continue;
    const destination = mapping.get(layer);
    if (destination !== undefined) remapped |= 1 << destination;
  }
  return remapped >>> 0;
}

/** The macros with every layer their steps turn on or off moved: a step taps,
 *  presses or releases an action, which may be a layer's. */
export function remapMacros(macros: readonly MacroOp[][], mapping: LayerMapping): MacroOp[][] {
  return macros.map((ops, index) =>
    ops.map((op, step) => {
      const path = `macro ${index} step ${step}`;
      if (typeof op === "string") return op;
      if ("Tap" in op) return { Tap: remapAction(op.Tap, mapping, path) };
      if ("Press" in op) return { Press: remapAction(op.Press, mapping, path) };
      if ("Release" in op) return { Release: remapAction(op.Release, mapping, path) };
      return structuredClone(op);
    }),
  );
}

export function remapMorse(morse: Morse, mapping: LayerMapping, index: number): Morse {
  return {
    ...structuredClone(morse),
    actions: morse.actions.map(([pattern, action]) => [pattern, remapAction(action, mapping, `morse ${index}`)]),
  };
}

export function remapFork(fork: Fork, mapping: LayerMapping, index: number): Fork {
  return {
    ...structuredClone(fork),
    layers: fork.layers === 0xffffffff ? fork.layers : remapMask(fork.layers, mapping),
    trigger: remapKeyAction(fork.trigger, mapping, `fork ${index} trigger`),
    negative_output: remapKeyAction(fork.negative_output, mapping, `fork ${index} negative`),
    positive_output: remapKeyAction(fork.positive_output, mapping, `fork ${index} positive`),
  };
}

export function remapBehaviorOptions(options: BehaviorOptions | null, mapping: LayerMapping): BehaviorOptions | null {
  if (!options) return null;
  return {
    ...structuredClone(options),
    tri_layer: options.tri_layer?.map((layer) => mapLayer(layer, mapping, "tri-layer behavior")) as [number, number, number] | undefined,
  };
}

export function remapAutoMouseLayers(configs: readonly AutoMouseLayerConfig[], mapping: LayerMapping): AutoMouseLayerConfig[] {
  return configs.map((config) => ({
    ...structuredClone(config),
    target_layer: mapLayer(config.target_layer, mapping, "auto-mouse layer"),
  }));
}

export function remapPointing(pointing: PointingConfig | null, mapping: LayerMapping): PointingConfig | null {
  if (!pointing) return null;
  return {
    ...structuredClone(pointing),
    overrides: pointing.overrides.map((override) => ({
      ...structuredClone(override),
      layer: mapLayer(override.layer, mapping, "pointing override"),
    })),
  };
}

export function remapRuntimeRules(rules: readonly RuntimeLightingRule[], mapping: LayerMapping): RuntimeLightingRule[] {
  return rules.map((cell, index) => {
    const condition = cell.cell.conditions.layer;
    return {
      ...structuredClone(cell),
      cell: {
        ...structuredClone(cell.cell),
        conditions: {
          ...structuredClone(cell.cell.conditions),
          layer:
            condition === undefined
              ? undefined
              : { ...condition, layer: mapLayer(condition.layer, mapping, `runtime lighting condition ${index}`) },
        },
      },
    };
  });
}

/** A layer's painted lights after the move; a painted layer that goes is refused. */
export function remapScenes(scenes: readonly LightingSceneCell[], mapping: LayerMapping, metadata: readonly LayerMetadata[]): LightingSceneCell[] {
  return scenes.map((cell) => {
    const layer = mapping.get(cell.layer);
    // Every other surface refuses rather than dropping; painted cells are no
    // different, and losing them is not part of deleting a layer.
    if (layer === undefined) throw new Error(`${layerName([...metadata], cell.layer)} still has painted lighting; clear it first`);
    return { ...structuredClone(cell), layer };
  });
}

/**
 * Plan a lossless fixed-capacity delete or reorder. This is deliberately pure:
 * callers must finish this preflight before issuing the first device write.
 */
export function planLayerRewrite(
  snapshot: LayerRewriteSnapshot,
  operation: LayerStructureOperation,
): LayerRewrite {
  const occupied = occupiedPrefix(snapshot.metadata);
  if (occupied < 1) throw new Error("the keyboard must retain a base layer");
  if (operation.layer < 0 || operation.layer >= occupied) {
    throw new Error(`${layerName(snapshot.metadata, operation.layer)} is not occupied`);
  }
  const activeNonDefault = snapshot.activeLayers.filter(
    (layer) => layer !== snapshot.defaultLayer,
  );
  if (activeNonDefault.length > 0) {
    throw new Error(`release active layer(s) ${activeNonDefault.join(", ")} before editing layers`);
  }

  const order = Array.from({ length: occupied }, (_, layer) => layer);
  if (operation.type === "delete") {
    if (occupied === 1) throw new Error("the base layer cannot be deleted");
    if (operation.layer === snapshot.defaultLayer) {
      throw new Error("make another layer the default before deleting this layer");
    }
    order.splice(operation.layer, 1);
  } else {
    if (operation.to < 0 || operation.to >= occupied) {
      throw new Error(`destination ${operation.to} is outside the occupied layer range`);
    }
    const [moved] = order.splice(operation.layer, 1);
    order.splice(operation.to, 0, moved);
  }

  const mapping = new Map(order.map((source, destination) => [source, destination]));
  assertImmutableLayerRefsStayPut(snapshot, mapping);

  const capacity = snapshot.metadata.length;
  const keyCount = snapshot.layers[0]?.length ?? 0;
  const encoderCount = snapshot.encoders[0]?.length ?? 0;
  if (snapshot.layers.length !== capacity || snapshot.encoders.length !== capacity) {
    throw new Error("layer transaction snapshot does not cover the full firmware capacity");
  }

  const layers = Array.from({ length: capacity }, (_, destination) => {
    const source = order[destination];
    if (source === undefined) return Array.from({ length: keyCount }, () => "Transparent" as KeyAction);
    return snapshot.layers[source].map((action, key) =>
      remapKeyAction(action, mapping, `layer ${source} key ${key}`),
    );
  });
  const encoders = Array.from({ length: capacity }, (_, destination) => {
    const source = order[destination];
    if (source === undefined) return Array.from({ length: encoderCount }, noEncoder);
    return snapshot.encoders[source].map((encoder, index) => remapEncoder(encoder, mapping, `layer ${source} encoder ${index}`));
  });
  const metadata = Array.from({ length: capacity }, (_, destination) => {
    const source = order[destination];
    return source === undefined
      ? { occupied: false, name: "" }
      : structuredClone(snapshot.metadata[source]);
  });

  return {
    ...snapshot,
    order,
    metadata,
    layers,
    encoders,
    defaultLayer: mapLayer(snapshot.defaultLayer, mapping, "default layer"),
    activeLayers: snapshot.activeLayers.map((layer) =>
      mapLayer(layer, mapping, "active layer state"),
    ),
    combos: snapshot.combos.map((combo, index) => remapCombo(combo, mapping, index)),
    morse: snapshot.morse.map((morse, index) => remapMorse(morse, mapping, index)),
    forks: snapshot.forks.map((fork, index) => remapFork(fork, mapping, index)),
    ...(snapshot.macroOps ? { macroOps: remapMacros(snapshot.macroOps, mapping) } : {}),
    behaviorOptions: remapBehaviorOptions(snapshot.behaviorOptions, mapping),
    autoMouseLayers: remapAutoMouseLayers(snapshot.autoMouseLayers, mapping),
    scenes: remapScenes(snapshot.scenes, mapping, snapshot.metadata),
    runtimeConditionalScenes: remapRuntimeRules(snapshot.runtimeConditionalScenes, mapping),
    wakeLayers: remapMask(snapshot.wakeLayers, mapping),
    pointing: remapPointing(snapshot.pointing, mapping),
  };
}

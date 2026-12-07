// A layer change in the draft (layers moved, deleted or added) and what it
// rewrote. A layer operation rewrites every reference to a layer that moves
// (layers/management.ts), so the draft holds, besides the layers themselves,
// combos, tap patterns, forks, keys on other layers, settings and lights that
// differ from the keyboard only because of it. Review & send shows and
// discards them with the layer change, and a discard of anything else, while
// the layer change stays, maps the keyboard's value through it (ADR 0062).
// Pure: state in, plain data out.

import type { WorkbenchState } from "../../model/workbench-state";
import type { AutoMouseLayerConfig, BehaviorOptions, ComboDefinition, EncoderAction, Fork, KeyAction, MacroOp, Morse, PointingConfig } from "../../vendor/rynk-wasm/rynk_wasm";
import type { RuntimeLightingRule } from "../../session/types";
import { layerSlotMapping, layerStructure, type LayerStructure } from "../../model/layer-structure";
import { sameValue } from "../../model/deep-equal";
import {
  mapLayer,
  remapAutoMouseLayers,
  remapBehaviorOptions,
  remapCombo,
  remapEncoder,
  remapFork,
  remapKeyAction,
  remapMacros,
  remapMask,
  remapMorse,
  remapPointing,
  remapRuntimeRules,
  type LayerMapping,
} from "../../layers/management";
import type { SyncItem } from "../../sync";

export interface LayerChange {
  structure: LayerStructure;
  /** The keyboard's slot of each layer to its slot in what you want, matched by name
   *  (`layerSlotMapping`); a deleted layer has none. */
  forward: LayerMapping;
  /** The other way; an added layer has none. */
  back: LayerMapping;
}

/** The layer change between what the keyboard holds and what you want, or null when the layers are the same (or only renamed). */
export function layerChangeOf(state: Pick<WorkbenchState, "base" | "want">): LayerChange | null {
  const structure = layerStructure(state.base.metadata, state.want.metadata);
  if (!structure) return null;
  const forward = layerSlotMapping(state.base.metadata, state.want.metadata);
  const back = new Map([...forward].map(([from, to]) => [to, from]));
  return { structure, forward, back };
}

/** An item's value with every layer it names passed through `mapping`, or null
 *  when it names a layer the mapping lacks. An item that names no layer comes
 *  back as it was. A key, an encoder or a layer's lights are mapped by what
 *  they hold, not where they sit; those of the layers that changed slot go
 *  with the layer change whole (`changes.ts`). */
export function mappedValue(item: SyncItem, value: unknown, mapping: LayerMapping): { value: unknown } | null {
  try {
    return { value: remapped(item, value, mapping) };
  } catch {
    return null;
  }
}

function remapped(item: SyncItem, value: unknown, mapping: LayerMapping): unknown {
  if (value === undefined || value === null) return value;
  switch (item.kind) {
    case "key":
      return remapKeyAction(value as KeyAction, mapping, "key");
    case "encoder":
      return remapEncoder(value as EncoderAction, mapping, "encoder");
    case "slot":
      if (item.table === "combos") return remapCombo(value as ComboDefinition, mapping, item.index);
      if (item.table === "morse") return remapMorse(value as Morse, mapping, item.index);
      return remapFork(value as Fork, mapping, item.index);
    case "defaultLayer":
      return mapLayer(value as number, mapping, "default layer");
    case "behaviorOptions":
      return remapBehaviorOptions(value as BehaviorOptions, mapping);
    case "autoMouseLayers":
      return remapAutoMouseLayers(value as AutoMouseLayerConfig[], mapping);
    case "pointing":
      return remapPointing(value as PointingConfig, mapping);
    case "wakeLayers":
      return remapMask(value as number, mapping);
    case "rules":
      return remapRuntimeRules(value as RuntimeLightingRule[], mapping);
    case "macros":
      return remapMacros(value as MacroOp[][], mapping);
    default:
      return value;
  }
}

/** Whether a drafted item differs from the keyboard only by the layer change:
 *  the keyboard's value, mapped through it, is what you want. */
export function onlyRewritten(change: LayerChange, item: SyncItem, before: unknown, after: unknown): boolean {
  if (sameValue(before, after)) return false;
  const forward = mappedValue(item, before, change.forward);
  return forward !== null && sameValue(forward.value, after);
}

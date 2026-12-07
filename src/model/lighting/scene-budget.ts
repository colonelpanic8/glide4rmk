// The scene-cell budget: the keyboard stores every layer's per-key lights in
// one table of cells (its size is the `lighting.scenes` capability), so a
// layer's lights fit only beside the others'. How many each layer uses, and
// what to say when a layout needs more than the table holds. Pure.

import type { LightingSceneCell } from "../../vendor/rynk-wasm/rynk_wasm";
import { layerName } from "../layer-names";

/** One layer's share of the table. */
export interface LayerCells {
  layer: number;
  cells: number;
}

export interface SceneBudget {
  /** Cells the keyboard holds, all layers together. */
  capacity: number;
  /** Cells used, all layers together. */
  used: number;
  /** The layers that use any, by layer. */
  layers: LayerCells[];
}

/** How many cells each layer uses of a table of `capacity`. */
export function sceneBudget(scenes: readonly Pick<LightingSceneCell, "layer">[], capacity: number): SceneBudget {
  const counts = new Map<number, number>();
  for (const { layer } of scenes) counts.set(layer, (counts.get(layer) ?? 0) + 1);
  const layers = [...counts].sort(([a], [b]) => a - b).map(([layer, cells]) => ({ layer, cells }));
  return { capacity, used: scenes.length, layers };
}

/** The budget with `layer`'s cells replaced by `cells` of its own: what putting lights on it leaves. */
export function withLayerCells(budget: SceneBudget, layer: number, cells: number): SceneBudget {
  const others = budget.layers.filter((entry) => entry.layer !== layer);
  const layers = cells > 0 ? [...others, { layer, cells }].sort((a, b) => a.layer - b.layer) : others;
  return { ...budget, used: layers.reduce((sum, entry) => sum + entry.cells, 0), layers };
}

/** Cells used beyond the capacity; 0 when it fits. */
export const overBy = (budget: SceneBudget): number => Math.max(0, budget.used - budget.capacity);

/** Whether going from `before` to `after` needs room the keyboard lacks: over
 *  its capacity with more cells than before. A change that frees cells always
 *  passes, so a layout over the limit (a file made for a bigger table) can be
 *  brought under it a layer at a time. */
export const needsRoom = (before: SceneBudget, after: SceneBudget): boolean => overBy(after) > 0 && after.used > before.used;

/** "Base (80), Lower (80) and Magic (44)": the layers that use most first. */
export function layerShares(budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined): string {
  const named = [...budget.layers].sort((a, b) => b.cells - a.cells || a.layer - b.layer).map((entry) => `${layerName(metadata, entry.layer)} (${entry.cells})`);
  return named.length <= 1 ? (named[0] ?? "") : `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}`;
}

/** Why a layout's lights do not fit, which layers hold them and how to free
 *  room: "This layout needs 204 scene cells; the keyboard holds 160, … used by
 *  Base (80), … Clear a layer's lights, or light fewer keys, to free 44." */
export function overBudgetMessage(budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined): string {
  const over = overBy(budget);
  return (
    `This layout needs ${budget.used} scene cells; the keyboard holds ${budget.capacity}, all layers together. ` +
    `They are used by ${layerShares(budget, metadata)}. ` +
    `Clear a layer's lights, or light fewer keys, to free ${over}.`
  );
}

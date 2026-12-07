// The scene-cell budget: the keyboard stores every layer's per-key lights in
// one table of cells (its size is the `lighting.scenes` capability), so a
// layer's lights fit only beside the others'. How many each layer uses, and
// what to say when a layout needs more than the table holds. Pure.
//
// A cell is one key's light on one layer. The firmware keys its table by
// (layer, LED): "Cells are unique per `(layer, slot)`" (rmk
// `lighting/standard/scenes.rs`, `SceneTable`), so setting a key's light again
// replaces its cell, and a replace that names one key twice on a layer is
// refused (`engine.rs`, `put_scene_chunk`). A key unlit on a layer has no cell;
// a key lit black has one; the same light on several layers is a cell on each.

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

type CellPlace = Pick<LightingSceneCell, "layer" | "led_id">;

const placeOf = ({ layer, led_id }: CellPlace) => `${layer}:${led_id}`;

/** The cells with one per key and layer, as the keyboard keeps them: of several for one key on a layer, the last given stays. */
export function oneCellPerKey<Cell extends CellPlace>(cells: readonly Cell[]): Cell[] {
  const last = new Map<string, Cell>();
  for (const cell of cells) last.set(placeOf(cell), cell);
  return last.size === cells.length ? [...cells] : cells.filter((cell) => last.get(placeOf(cell)) === cell);
}

/** How many cells each layer uses of a table of `capacity`: one per key and layer. */
export function sceneBudget(scenes: readonly CellPlace[], capacity: number): SceneBudget {
  const places = new Set<string>();
  const counts = new Map<number, number>();
  for (const cell of scenes) {
    const place = placeOf(cell);
    if (places.has(place)) continue;
    places.add(place);
    counts.set(cell.layer, (counts.get(cell.layer) ?? 0) + 1);
  }
  const layers = [...counts].sort(([a], [b]) => a - b).map(([layer, cells]) => ({ layer, cells }));
  return { capacity, used: places.size, layers };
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

/** Why they do not fit, after a consequence ("Nothing was pasted: …"): "the
 *  layout would need 204 scene cells and the keyboard holds 160, all layers
 *  together. Used by Base (80), …: clear a layer's lights, or light fewer keys,
 *  to free 44." The operations' words; screens say it in their voice (terms). */
export function overBudgetReason(budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined): string {
  return (
    `the layout would need ${budget.used} scene cells and the keyboard holds ${budget.capacity}, all layers together. ` +
    `Used by ${layerShares(budget, metadata)}: clear a layer's lights, or light fewer keys, to free ${overBy(budget)}.`
  );
}

/** An operation's refusal, the consequence first: "These lights don't fit: the layout would need …". */
export const overBudgetMessage = (budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined): string =>
  `These lights don't fit: ${overBudgetReason(budget, metadata)}`;

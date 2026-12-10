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

import type { LightingEffect, LightingSceneCell } from "../lighting-types";
import { layerName } from "../layer-names";
import { differentLights } from "./sources";

/** One layer's share of the table. */
export interface LayerCells {
  layer: number;
  cells: number;
}

/** Distinct-light style pool share: the firmware interns each distinct effect
 *  once (`SCENE_STYLE_CAP`), separate from the cell table. */
export interface StyleBudget {
  /** Distinct lights the keyboard's pool holds, all layers together. */
  capacity: number;
  /** Distinct lights used, all layers together. */
  used: number;
}

export interface SceneBudget {
  /** Cells the keyboard holds, all layers together. */
  capacity: number;
  /** Cells used, all layers together. */
  used: number;
  /** The layers that use any, by layer. */
  layers: LayerCells[];
  /** Distinct-light pool budget, when the firmware reports one. */
  styles?: StyleBudget;
}

type CellPlace = Pick<LightingSceneCell, "layer" | "led_id">;
type SceneCellPlace = CellPlace & { effect?: LightingEffect };

const placeOf = ({ layer, led_id }: CellPlace) => `${layer}:${led_id}`;

/** The cells with one per key and layer, as the keyboard keeps them: of several for one key on a layer, the last given stays. */
export function oneCellPerKey<Cell extends CellPlace>(cells: readonly Cell[]): Cell[] {
  const last = new Map<string, Cell>();
  for (const cell of cells) last.set(placeOf(cell), cell);
  return last.size === cells.length ? [...cells] : cells.filter((cell) => last.get(placeOf(cell)) === cell);
}

/** How many cells each layer uses of a table of `capacity`: one per key and layer.
 *  When `styleCapacity` is known, also counts the distinct lights they use. */
export function sceneBudget(
  scenes: readonly SceneCellPlace[],
  capacity: number,
  styleCapacity?: number | null,
): SceneBudget {
  const deduped = oneCellPerKey(scenes);
  const counts = new Map<number, number>();
  for (const cell of deduped) {
    counts.set(cell.layer, (counts.get(cell.layer) ?? 0) + 1);
  }
  const layers = [...counts].sort(([a], [b]) => a - b).map(([layer, cells]) => ({ layer, cells }));
  const styles =
    styleCapacity === undefined || styleCapacity === null
      ? undefined
      : {
          capacity: styleCapacity,
          used: differentLights(deduped.filter((cell): cell is CellPlace & { effect: LightingEffect } => cell.effect !== undefined)),
        };
  return styles ? { capacity, used: deduped.length, layers, styles } : { capacity, used: deduped.length, layers };
}

/** The budget with `layer`'s cells replaced by `cells` of its own: what putting lights on it leaves. */
export function withLayerCells(budget: SceneBudget, layer: number, cells: number): SceneBudget {
  const others = budget.layers.filter((entry) => entry.layer !== layer);
  const layers = cells > 0 ? [...others, { layer, cells }].sort((a, b) => a.layer - b.layer) : others;
  return { ...budget, used: layers.reduce((sum, entry) => sum + entry.cells, 0), layers };
}

/** Cells used beyond the capacity; 0 when it fits. */
export const overBy = (budget: SceneBudget): number => Math.max(0, budget.used - budget.capacity);

/** Distinct lights used beyond the style pool capacity; 0 when it fits or unreported. */
export const stylesOverBy = (budget: SceneBudget): number =>
  budget.styles ? Math.max(0, budget.styles.used - budget.styles.capacity) : 0;

/** Whether either the cell table or the distinct-light style pool is over capacity. */
export const isOverBudget = (budget: SceneBudget): boolean => overBy(budget) > 0 || stylesOverBy(budget) > 0;

/** Whether going from `before` to `after` needs room the keyboard lacks: over
 *  cell capacity with more cells than before, or over style-pool capacity with
 *  more distinct lights than before. A change that frees cells/styles always
 *  passes, so a layout over the limit (a file made for a bigger table) can be
 *  brought under it a layer at a time. */
export const needsRoom = (before: SceneBudget, after: SceneBudget): boolean =>
  (overBy(after) > 0 && after.used > before.used) ||
  (stylesOverBy(after) > 0 && (after.styles?.used ?? 0) > (before.styles?.used ?? 0));

/** "Base (80), Lower (80) and Magic (44)": the layers that use most first. */
export function layerShares(budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined): string {
  const named = [...budget.layers].sort((a, b) => b.cells - a.cells || a.layer - b.layer).map((entry) => `${layerName(metadata, entry.layer)} (${entry.cells})`);
  return named.length <= 1 ? (named[0] ?? "") : `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}`;
}

/** Why they do not fit, after a consequence ("Nothing was pasted: …").
 *  The operations' words; screens say it in their voice (terms). */
export function overBudgetReason(budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined): string {
  const cellsOver = overBy(budget);
  const stylesOver = stylesOverBy(budget);
  const shares = layerShares(budget, metadata);
  if (cellsOver > 0 && stylesOver > 0 && budget.styles) {
    return (
      `the layout would need ${budget.used} scene cells (the keyboard holds ${budget.capacity}) and ` +
      `${budget.styles.used} different lights (the keyboard holds ${budget.styles.capacity}), all layers together. ` +
      `Used by ${shares}: clear a layer's lights, or reuse colours and effects, to free ${cellsOver} cells and ${stylesOver} lights.`
    );
  }
  if (stylesOver > 0 && budget.styles) {
    return (
      `the layout would need ${budget.styles.used} different lights and the keyboard holds ${budget.styles.capacity}, all layers together. ` +
      `Used by ${shares}: reuse colours or effects across keys, or clear a layer's lights, to free ${stylesOver}.`
    );
  }
  return (
    `the layout would need ${budget.used} scene cells and the keyboard holds ${budget.capacity}, all layers together. ` +
    `Used by ${shares}: clear a layer's lights, or light fewer keys, to free ${cellsOver}.`
  );
}

/** An operation's refusal, the consequence first: "These lights don't fit: the layout would need …". */
export const overBudgetMessage = (budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined): string =>
  `These lights don't fit: ${overBudgetReason(budget, metadata)}`;

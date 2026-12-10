// The scene budget in the screen's voice: the line Layer lights, RGB Overview
// and RGB Studio show, and, over either the cell limit or the distinct-light
// style pool, what to do (the counting: model/lighting/scene-budget).

import { layerShares, overBy, stylesOverBy, type SceneBudget } from "../../model/lighting/scene-budget";
import type { TermId, TermValues } from "../terms";

type Term = (id: TermId, values?: TermValues) => string;

/** "80 of 160 key lights, all layers together: Lower (80) · 16 of 64 different
 *  lights", or over a limit "Too many for the keyboard: …". `after`: the budget
 *  once a change is made ("with this"). */
export function budgetWords(
  term: Term,
  budget: SceneBudget,
  metadata: readonly { name: string }[] | null | undefined,
  after: boolean,
  { showPool = true }: { showPool?: boolean } = {},
): string {
  const counts = { used: budget.used, capacity: budget.capacity };
  const over = overBy(budget);
  const stylesOver = stylesOverBy(budget);
  if (over > 0) {
    const base = term(after ? "lighting.budgetOverWith" : "lighting.budgetOver", {
      ...counts,
      layers: layerShares(budget, metadata),
      over,
    });
    if (stylesOver > 0 && budget.styles) {
      return `${base} ${term("rgb.pool", { used: budget.styles.used, capacity: budget.styles.capacity })}.`;
    }
    return base;
  }
  if (stylesOver > 0 && budget.styles) {
    return term(after ? "lighting.budgetStylesOverWith" : "lighting.budgetStylesOver", {
      used: budget.styles.used,
      capacity: budget.styles.capacity,
      over: stylesOver,
    });
  }
  const line = term(after ? "lighting.budgetWith" : "lighting.budget", counts);
  const withLayers = budget.layers.length > 0 ? `${line}: ${layerShares(budget, metadata)}` : line;
  if (showPool && budget.styles) {
    return `${withLayers} · ${term("rgb.pool", { used: budget.styles.used, capacity: budget.styles.capacity })}`;
  }
  return withLayers;
}

// The scene-cell budget in the screen's voice: the line RGB Lighting → Layers
// and RGB Studio show, and, over the limit, what to do (the counting:
// model/lighting/scene-budget).

import { layerShares, overBy, type SceneBudget } from "../../model/lighting/scene-budget";
import type { TermId, TermValues } from "../terms";

type Term = (id: TermId, values?: TermValues) => string;

/** "80 of 160 key lights, all layers together: Lower (80)", or over the limit
 *  "Too many for the keyboard: 204 of 160 …; … to free 44." `after`: the budget
 *  once a change is made ("with this"). */
export function budgetWords(term: Term, budget: SceneBudget, metadata: readonly { name: string }[] | null | undefined, after: boolean): string {
  const counts = { used: budget.used, capacity: budget.capacity };
  const over = overBy(budget);
  if (over > 0) return term(after ? "lighting.budgetOverWith" : "lighting.budgetOver", { ...counts, layers: layerShares(budget, metadata), over });
  const line = term(after ? "lighting.budgetWith" : "lighting.budget", counts);
  return budget.layers.length > 0 ? `${line}: ${layerShares(budget, metadata)}` : line;
}

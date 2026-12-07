// The scene-cell budget as one line: how many of the keyboard's cells are used,
// all layers together, and which layers use them; in red, with what to do,
// when a layout needs more than the keyboard holds. The capacity is the
// `lighting.scenes` capability's; the counting is model/lighting/scene-budget.

import { overBudgetMessage, overBy, layerShares, type SceneBudget } from "../../model/lighting/scene-budget";
import { cx } from "../kit";
import { useTerms } from "../terms";

export function SceneBudgetLine({
  budget,
  metadata,
  after = false,
}: {
  budget: SceneBudget;
  /** The layer names, as `layerMetadataOf` gives them. */
  metadata: readonly { name: string }[] | null;
  /** The budget once a change is made ("with this"), not as it is. */
  after?: boolean;
}) {
  const term = useTerms();
  const over = overBy(budget) > 0;
  const counts = { used: budget.used, capacity: budget.capacity };
  return (
    <div className={cx("text-small leading-relaxed", over ? "text-danger" : "text-faint")} data-scene-budget>
      <span className="tnum">{term(after ? "lighting.budgetWith" : "lighting.budget", counts)}</span>
      {over ? <span>. {overBudgetMessage(budget, metadata)}</span> : budget.layers.length > 0 && <span>: {layerShares(budget, metadata)}</span>}
    </div>
  );
}

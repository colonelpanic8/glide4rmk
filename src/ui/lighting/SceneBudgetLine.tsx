// The scene budget as one line: how many of the keyboard's cells and distinct
// styles are used, all layers together, and which layers use them; in red,
// consequence first and with what to do, when a layout needs more than the
// keyboard holds. The capacities are the `lighting.scenes` capability's; the
// counting is model/lighting/scene-budget, the words ./budget-words.

import { isOverBudget, type SceneBudget } from "../../model/lighting/scene-budget";
import { cx } from "../kit";
import { useTerms } from "../terms";
import { budgetWords } from "./budget-words";

export function SceneBudgetLine({
  budget,
  metadata,
  after = false,
  showPool = true,
}: {
  budget: SceneBudget;
  /** The layer names, as `layerMetadataOf` gives them. */
  metadata: readonly { name: string }[] | null;
  /** The budget once a change is made ("with this"), not as it is. */
  after?: boolean;
  /** Show the style pool count alongside cells when under the limit (Overview shows its own line). */
  showPool?: boolean;
}) {
  const term = useTerms();
  const over = isOverBudget(budget);
  return (
    <div className={cx("text-small leading-relaxed tnum", over ? "text-danger" : "text-faint")} data-scene-budget>
      {budgetWords(term, budget, metadata, after, { showPool })}
    </div>
  );
}

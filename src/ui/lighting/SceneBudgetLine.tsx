// The scene-cell budget as one line: how many of the keyboard's cells are used,
// all layers together, and which layers use them; in red, consequence first and
// with what to do, when a layout needs more than the keyboard holds. The
// capacity is the `lighting.scenes` capability's; the counting is
// model/lighting/scene-budget, the words ./budget-words.

import { overBy, type SceneBudget } from "../../model/lighting/scene-budget";
import { cx } from "../kit";
import { useTerms } from "../terms";
import { budgetWords } from "./budget-words";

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
  return (
    <div className={cx("text-small leading-relaxed tnum", over ? "text-danger" : "text-faint")} data-scene-budget>
      {budgetWords(term, budget, metadata, after)}
    </div>
  );
}

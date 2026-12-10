// Re-points every rule conditioned on one layer at another, keeping order and
// the active/inactive sense (the retarget_layer rule in model/lighting/rules).

import { useState } from "react";
import { retargetLayer, rulesOnLayer, type Rules } from "../../../model/lighting/rules";
import { Button } from "../../kit";
import { useTerms } from "../../terms";

const PICK = "mt-1 w-full rounded-md border border-line bg-raised px-2 py-1.5 text-body text-ink";

export function MoveLayerRules({
  rules,
  numLayers,
  nameOf,
  onRules,
}: {
  rules: Rules;
  numLayers: number;
  nameOf: (layer: number) => string;
  onRules: (rules: Rules) => void;
}) {
  const term = useTerms();
  const [moveFrom, setMoveFrom] = useState<number | null>(null);
  const [moveTo, setMoveTo] = useState(0);

  const layerCounts = new Map<number, number>();
  for (const entry of rules) {
    const layer = entry.cell.conditions.layer?.layer;
    if (layer !== undefined) layerCounts.set(layer, (layerCounts.get(layer) ?? 0) + 1);
  }
  const sourceLayers = [...layerCounts.keys()].sort((a, b) => a - b);
  const source = moveFrom !== null && layerCounts.has(moveFrom) ? moveFrom : sourceLayers[0];
  if (source === undefined) return null;
  const count = rulesOnLayer(rules, source).length;

  return (
    <div className="mt-2 rounded-lg border border-line-soft bg-well p-2.5">
      <div className="text-body font-medium text-ink">{term("rules.moveTitle")}</div>
      <p className="mt-1 text-caption leading-relaxed text-faint">
        Re-points every rule conditioned on one layer at another, keeping order and the active/inactive sense. Key bindings stay where they are.
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-small text-faint">
          From
          <select value={source} onChange={(e) => setMoveFrom(Number(e.target.value))} className={PICK}>
            {sourceLayers.map((layer) => (
              <option key={layer} value={layer}>
                {nameOf(layer)} · {layerCounts.get(layer)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-small text-faint">
          To
          <select value={moveTo} onChange={(e) => setMoveTo(Number(e.target.value))} className={PICK}>
            {Array.from({ length: numLayers }, (_, n) => (
              <option key={n} value={n}>
                {nameOf(n)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Button
        variant="outline"
        className="mt-2 w-full py-1"
        disabled={moveTo === source || count === 0}
        onClick={() => onRules(retargetLayer(rules, source, moveTo))}
      >
        {count === 1 ? term("rules.moveOne", { layer: nameOf(moveTo) }) : term("rules.moveMany", { count, layer: nameOf(moveTo) })}
      </Button>
    </div>
  );
}

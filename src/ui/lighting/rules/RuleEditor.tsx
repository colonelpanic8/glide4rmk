// The open rule: which key's light it sets, the conditions it waits for and
// the effect it shows. Conditions the firmware's rule table cannot store are
// not offered (capabilities: lighting.rules.indicators, lighting.rules.device).

import type { Rule } from "../../../model/lighting/rules";
import { SectionLabel } from "../../kit";
import { useCapabilities } from "../../use-capabilities";
import { useTerms } from "../../terms";
import { EffectEditor } from "../EffectEditor";
import { CellConditions } from "./CellConditions";
import { ConnectionCondition } from "./ConnectionCondition";
import { StateConditions } from "./StateConditions";

export function RuleEditor({
  rule,
  number,
  edit,
  onClose,
  leds,
  ledName,
  numLayers,
  nameOf,
  nodes,
}: {
  rule: Rule;
  /** Its place in the table, from 1. */
  number: number;
  edit: (next: Rule) => void;
  onClose: () => void;
  leds: readonly number[];
  ledName: (id: number) => string;
  numLayers: number;
  nameOf: (layer: number) => string;
  nodes: readonly number[];
}) {
  const term = useTerms();
  const capabilities = useCapabilities();
  // The tagged rule table alone carries the keyboard's own state; firmware with
  // only the earlier predicate bits speaks a shorter cell that has no room for it.
  const deviceState = capabilities.has("lighting.rules.device");
  const predicates = capabilities.has("lighting.rules.indicators");

  return (
    <div className="mt-2.5 flex flex-col gap-2.5 rounded-lg border border-line bg-raised p-2.5">
      <div className="flex items-center justify-between">
        <SectionLabel>{term("rules.number", { number })}</SectionLabel>
        <button type="button" onClick={onClose} className="cursor-pointer text-caption text-faint hover:text-mute">
          close
        </button>
      </div>

      <label className="flex items-center justify-between gap-3 text-body text-mute">
        {term("lighting.ruleKey")}
        <select
          value={rule.cell.led_id}
          onChange={(e) => edit({ ...rule, cell: { ...rule.cell, led_id: Number(e.target.value) } })}
          className="min-w-0 max-w-[62%] rounded-lg border border-line bg-well px-2 py-1 text-body text-ink"
        >
          {leds.map((id) => (
            <option key={id} value={id}>
              {ledName(id)} · LED {id}
            </option>
          ))}
        </select>
      </label>

      <CellConditions rule={rule} edit={edit} numLayers={numLayers} nameOf={nameOf} nodes={nodes} />

      {predicates && (
        <>
          <StateConditions rule={rule} edit={edit} numLayers={numLayers} nameOf={nameOf} deviceState={deviceState} />
          <ConnectionCondition rule={rule} edit={edit} />
        </>
      )}

      <div className="border-t border-line-soft pt-2">
        <SectionLabel>{term("rgb.effect")}</SectionLabel>
        <div className="mt-1.5">
          <EffectEditor value={rule.cell.effect} onChange={(effect) => edit({ ...rule, cell: { ...rule.cell, effect } })} />
        </div>
      </div>
    </div>
  );
}

// A rule's own cell conditions, which every firmware with a rule table stores:
// one layer active or not, the output mode, and a battery's level and charge.

import type { LightingChargeCondition, LightingConditionalSceneCell, LightingOutputMode } from "../../../model/lighting-types";
import type { Rule } from "../../../model/lighting/rules";
import { Segmented } from "../../kit";
import { useTerms } from "../../terms";
import { Condition, LevelField, SELECT } from "./fields";

const CHARGE_STATES: LightingChargeCondition[] = ["Any", "Charging", "Discharging", "Unknown"];
const OUTPUT_MODES: LightingOutputMode[] = ["AlwaysOn", "AlwaysOff", "PoweredOnly"];

type Conditions = LightingConditionalSceneCell["conditions"];

export function CellConditions({
  rule,
  edit,
  numLayers,
  nameOf,
  nodes,
}: {
  rule: Rule;
  edit: (next: Rule) => void;
  numLayers: number;
  nameOf: (layer: number) => string;
  /** The lighting nodes a battery condition can name: 0 the central half, then each peripheral. */
  nodes: readonly number[];
}) {
  const term = useTerms();
  const conditions = rule.cell.conditions;
  const set = (next: Partial<Conditions>) => edit({ ...rule, cell: { ...rule.cell, conditions: { ...conditions, ...next } } });
  const layer = conditions.layer;
  const battery = conditions.battery;

  return (
    <>
      <Condition label={term("rules.condLayer")} on={layer !== undefined} onToggle={(on) => set({ layer: on ? { layer: 0, active: true } : undefined })}>
        {layer && (
          <div className="flex items-center gap-1.5">
            <select
              value={layer.layer}
              onChange={(e) => set({ layer: { ...layer, layer: Number(e.target.value) } })}
              className="rounded-lg border border-line bg-well px-2 py-1 font-mono text-body text-ink"
            >
              {Array.from({ length: numLayers }, (_, n) => (
                <option key={n} value={n}>
                  {nameOf(n)}
                </option>
              ))}
            </select>
            <Segmented
              className="flex-1"
              size="sm"
              items={[
                { value: "active", label: "active" },
                { value: "inactive", label: "inactive" },
              ]}
              value={layer.active ? "active" : "inactive"}
              onChange={(choice) => set({ layer: { ...layer, active: choice === "active" } })}
            />
          </div>
        )}
      </Condition>

      <Condition
        label={term("rules.condOutputMode")}
        on={conditions.output_mode !== undefined}
        onToggle={(on) => set({ output_mode: on ? "AlwaysOn" : undefined })}
      >
        <select value={conditions.output_mode} onChange={(e) => set({ output_mode: e.target.value as LightingOutputMode })} className={SELECT}>
          {OUTPUT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode === "AlwaysOn" ? "always on" : mode === "AlwaysOff" ? "always off" : "plugged-in only"}
            </option>
          ))}
        </select>
      </Condition>

      <Condition
        label={term("rules.condBattery")}
        on={battery !== undefined}
        onToggle={(on) =>
          set({ battery: on ? { node: nodes[0] ?? 0, min_level: undefined, max_level: undefined, charge: "Any" } : undefined })
        }
      >
        {battery && (
          <div className="flex flex-col gap-1.5">
            <label className="flex items-center justify-between gap-3 text-body text-mute">
              {term("rules.node")}
              <select value={battery.node} onChange={(e) => set({ battery: { ...battery, node: Number(e.target.value) } })} className={SELECT}>
                {nodes.map((node) => (
                  <option key={node} value={node}>
                    {node === 0 ? term("rules.nodeCentral") : term("rules.nodePeripheral", { node })}
                  </option>
                ))}
              </select>
            </label>
            <LevelField label="At least" value={battery.min_level} onChange={(min_level) => set({ battery: { ...battery, min_level } })} />
            <LevelField label="At most" value={battery.max_level} onChange={(max_level) => set({ battery: { ...battery, max_level } })} />
            <label className="flex items-center justify-between gap-3 text-body text-mute">
              Charge
              <select
                value={battery.charge}
                onChange={(e) => set({ battery: { ...battery, charge: e.target.value as LightingChargeCondition } })}
                className={SELECT}
              >
                {CHARGE_STATES.map((charge) => (
                  <option key={charge} value={charge}>
                    {charge.toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </Condition>
    </>
  );
}

// A rule's conditions on the keyboard's state, which only the tagged rule
// table stores: whether effects run, other layers held or not, the lock
// lights, and (with the keyboard's own state) maintenance and the split link.

import type { LightingIndicatorCondition, LightingSplitForce, LightingSplitLink } from "../../../model/lighting-types";
import type { Rule } from "../../../model/lighting/rules";
import { maskHasLayer, setLayerInMask } from "../../../model/lighting/wake-layers";
import { useTerms } from "../../terms";
import { Condition, SELECT } from "./fields";

const LOCKS = [
  ["num_lock", "Num lock"],
  ["caps_lock", "Caps lock"],
  ["scroll_lock", "Scroll lock"],
] as const;

export function StateConditions({
  rule,
  edit,
  numLayers,
  nameOf,
  deviceState,
}: {
  rule: Rule;
  edit: (next: Rule) => void;
  numLayers: number;
  nameOf: (layer: number) => string;
  /** The table carries the keyboard's own state (maintenance, the split link). */
  deviceState: boolean;
}) {
  const term = useTerms();
  const layerSet = rule.layers;
  // No layer named is the same as no condition; collapse it so it reads honestly.
  const setLayerSet = (next: { active: number; inactive: number }) =>
    edit({ ...rule, layers: next.active === 0 && next.inactive === 0 ? undefined : next });
  const indicators = rule.indicators;
  const setIndicators = (next: LightingIndicatorCondition) => {
    const empty = next.num_lock === undefined && next.caps_lock === undefined && next.scroll_lock === undefined;
    edit({ ...rule, indicators: empty ? undefined : next });
  };
  const split = rule.split_transport;

  return (
    <>
      {/* Effects state: whether the extension band is rendering, which is what RGB_TOG flips. */}
      <Condition label={term("rules.condEffects")} on={rule.effects !== undefined} onToggle={(on) => edit({ ...rule, effects: on ? { enabled: true } : undefined })}>
        <select value={rule.effects?.enabled ? "on" : "off"} onChange={(e) => edit({ ...rule, effects: { enabled: e.target.value === "on" } })} className={SELECT}>
          <option value="on">effects on</option>
          <option value="off">effects off</option>
        </select>
      </Condition>

      {/* Other layers: every layer marked active must be held and none marked inactive, on top of the layer condition. */}
      <Condition label={term("rules.condOtherLayers")} on={layerSet !== undefined} onToggle={(on) => edit({ ...rule, layers: on ? { active: 0, inactive: 0 } : undefined })}>
        {layerSet && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 pl-2">
            {Array.from({ length: Math.min(32, numLayers) }, (_, n) => {
              const choice = maskHasLayer(layerSet.active, n) ? "active" : maskHasLayer(layerSet.inactive, n) ? "inactive" : "any";
              return (
                <label key={n} className="flex items-center justify-between gap-2 text-body text-mute">
                  <span className="truncate">{nameOf(n)}</span>
                  <select
                    value={choice}
                    onChange={(e) =>
                      setLayerSet({
                        active: setLayerInMask(layerSet.active, n, e.target.value === "active"),
                        inactive: setLayerInMask(layerSet.inactive, n, e.target.value === "inactive"),
                      })
                    }
                    className={SELECT}
                  >
                    <option value="any">any</option>
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                  </select>
                </label>
              );
            })}
          </div>
        )}
      </Condition>

      {/* Lock lights: each named lock must match the state the host reports. */}
      <Condition
        label={term("rules.condLocks")}
        on={indicators !== undefined}
        onToggle={(on) => edit({ ...rule, indicators: on ? { num_lock: undefined, caps_lock: true, scroll_lock: undefined } : undefined })}
      >
        {indicators && (
          <div className="flex flex-col gap-1.5 pl-2">
            {LOCKS.map(([lock, label]) => (
              <label key={lock} className="flex items-center justify-between gap-3 text-body text-mute">
                {label}
                <select
                  value={indicators[lock] === undefined ? "any" : indicators[lock] ? "on" : "off"}
                  onChange={(e) => setIndicators({ ...indicators, [lock]: e.target.value === "any" ? undefined : e.target.value === "on" })}
                  className={SELECT}
                >
                  <option value="any">any</option>
                  <option value="on">on</option>
                  <option value="off">off</option>
                </select>
              </label>
            ))}
          </div>
        )}
      </Condition>

      {deviceState && (
        <Condition
          label={term("rules.condMaintenance")}
          on={rule.maintenance !== undefined}
          onToggle={(on) => edit({ ...rule, maintenance: on ? { unlocked: true } : undefined })}
        >
          <select
            value={rule.maintenance?.unlocked ? "unlocked" : "locked"}
            onChange={(e) => edit({ ...rule, maintenance: { unlocked: e.target.value === "unlocked" } })}
            className={SELECT}
          >
            <option value="unlocked">unlocked</option>
            <option value="locked">locked</option>
          </select>
        </Condition>
      )}

      {deviceState && (
        <Condition
          label={term("rules.condSplit")}
          on={split !== undefined}
          onToggle={(on) => edit({ ...rule, split_transport: on ? { link: undefined, force: "Auto" } : undefined })}
        >
          {split && (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-small text-faint">
                Active link
                <select
                  value={split.link ?? "any"}
                  onChange={(e) =>
                    edit({ ...rule, split_transport: { ...split, link: e.target.value === "any" ? undefined : (e.target.value as LightingSplitLink) } })
                  }
                  className={`mt-1 w-full ${SELECT}`}
                >
                  <option value="any">any</option>
                  <option value="Wired">wired</option>
                  <option value="Ble">{term("ble.name")}</option>
                </select>
              </label>
              <label className="text-small text-faint">
                Force
                <select
                  value={split.force ?? "any"}
                  onChange={(e) =>
                    edit({ ...rule, split_transport: { ...split, force: e.target.value === "any" ? undefined : (e.target.value as LightingSplitForce) } })
                  }
                  className={`mt-1 w-full ${SELECT}`}
                >
                  <option value="any">any</option>
                  <option value="Auto">automatic</option>
                  <option value="Wired">forced wired</option>
                  <option value="Ble">forced Bluetooth</option>
                </select>
              </label>
            </div>
          )}
        </Condition>
      )}
    </>
  );
}

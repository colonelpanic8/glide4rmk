// The mutable conditional-rules editor: an ordered table of {conditions, LED,
// effect} the host owns, distinct from the board's compiled conditional source
// (which is read-only and shown by FirmwareRulesPanel).
//
// Order is the meaning. Matching rules compose top to bottom and a later rule
// wins any LED an earlier one also claims, so the list is never sorted and
// reordering is a real edit. The rules being edited are in the draft (io.setRules):
// Send writes the whole table with everything else.
//
// Hidden entirely on firmware without RUNTIME_CONDITIONAL_SCENES. Its parts, by
// job, are in rules/: the list, moving rules between layers, the open rule's
// editor with its conditions, and the fields they are built from.

import { lightingKeyLegend } from "./keyLegend";
import { LIVE_VIEW } from "../../model/lighting/preview";
import { useEffect, useMemo, useState } from "react";
import { useDevice, useWorkbench } from "../state";
import { busyOf } from "../../model/busy-state";
import { conditionalTablesEqual } from "../../model/lighting/compare";
import { Button, SectionLabel } from "../kit";
import { useCapabilities, useCapability } from "../use-capabilities";
import { PlusIcon } from "../icons";
import { previewFromDevice, runtimeConditionalRuleMatches, runtimeConditionalSupported } from "../../model/lighting/firmware-rules";
import { keyAddressWithLegend } from "../key-address";
import { layerName } from "../layer-names";
import { appendRule, moveRule, newRule, removeRule, replaceRule, type Rule, type Rules } from "../../model/lighting/rules";
import { useTextContext } from "../useKeyText";
import { useTerms } from "../terms";
import { RuleList } from "./rules/RuleList";
import { MoveLayerRules } from "./rules/MoveLayerRules";
import { RuleEditor } from "./rules/RuleEditor";
import { extensionOf, layerMetadataOf, outputModeOf } from "../../model/wanted";

const DEFAULT_EFFECT = { Solid: { color: { r: 40, g: 160, b: 255 } } } as const;

export function ConditionalRulesPanel() {
  const { bundle, state, io } = useWorkbench();
  const term = useTerms();
  const device = useDevice();
  const text = useTextContext();
  const ruleTable = useCapability("lighting.rules");
  const capabilities = useCapabilities();
  const [selectedRule, setSelectedRule] = useState<Rule | null>(null);
  const connected = bundle.session.kind !== "offline";
  const outputMode = outputModeOf(state)?.mode;
  const extension = extensionOf(state);
  const effectsEnabled = extension ? extension.state.value !== 0 : null;

  useEffect(() => {
    if (connected) void io.refreshDeviceState();
  }, [connected, io]);

  const preview = useMemo(
    () => (connected ? previewFromDevice(device, state.want.defaultLayer, { outputMode, effectsEnabled }) : null),
    [connected, device, state.want.defaultLayer, outputMode, effectsEnabled],
  );

  const ledLabels = useMemo(() => {
    const labels = new Map<number, string>();
    for (const key of bundle.model.keys) {
      if (key.ledId === undefined) continue;
      const label = lightingKeyLegend(text, key, state.want.layers, bundle.caps.num_cols, LIVE_VIEW, device.activeLayers, state.want.defaultLayer);
      labels.set(key.ledId, keyAddressWithLegend({ ...key, label }));
    }
    return labels;
  }, [bundle.model, bundle.caps.num_cols, state.want.layers, device.activeLayers, state.want.defaultLayer, text]);

  const ledOptions = useMemo(() => [...ledLabels.keys()].sort((a, b) => a - b), [ledLabels]);
  const nameOf = (layer: number) => layerName(layerMetadataOf(state), layer);

  // Battery conditions name a lighting node: the central half is node 0 and
  // each split peripheral follows. Nothing here invents nodes the device did
  // not describe.
  const peripherals = capabilities.get("split")?.slots ?? 0;
  const nodes = useMemo(() => Array.from({ length: 1 + peripherals }, (_, node) => node), [peripherals]);

  if (!runtimeConditionalSupported(ruleTable) || ruleTable === undefined) return null;

  const rules = state.want.runtimeConditionalScenes;
  const selectedIndex = selectedRule === null ? -1 : rules.indexOf(selectedRule);
  const selected = selectedIndex === -1 ? null : selectedIndex;
  const dirty = !conditionalTablesEqual(rules, state.base.runtimeConditionalScenes);
  const full = rules.length >= ruleTable.slots;
  const ledName = (id: number) => ledLabels.get(id) ?? `LED ${id}`;
  const numLayers = bundle.caps.num_layers;

  const setRules = (cells: Rules) => void io.setRules(cells);

  const edit = (index: number, cell: Rule) => {
    setRules(replaceRule(rules, index, cell));
    if (index === selected) setSelectedRule(cell);
  };

  const move = (index: number, to: number) => {
    const next = moveRule(rules, index, to);
    if (next !== rules) setRules(next);
  };

  const add = () => {
    if (full) return;
    const rule = newRule(ledOptions[0] ?? 0, DEFAULT_EFFECT);
    setRules(appendRule(rules, rule));
    setSelectedRule(rule);
  };

  const rule = selected === null ? undefined : rules[selected];

  return (
    <div>
      <div className="flex items-center justify-between">
        <SectionLabel>{term("rgb.statusRules")}</SectionLabel>
        {dirty && state.batchMode && <span className="text-caption text-warn">{term("rules.notSent")}</span>}
      </div>
      <p className="mt-1 text-small leading-relaxed text-faint">{term("rgb.statusRulesLine", { rules: rules.length, capacity: ruleTable.slots })}</p>

      <RuleList
        rules={rules}
        selected={selected}
        onOpen={setSelectedRule}
        onMove={move}
        onDrop={(index) => setRules(removeRule(rules, index))}
        ledName={ledName}
        nameOf={nameOf}
        isRuleActive={preview ? (entry) => runtimeConditionalRuleMatches(entry, preview) : undefined}
      />

      <Button
        variant="outline"
        className="mt-2 w-full py-1"
        disabled={full || ledOptions.length === 0}
        title={full ? `The table is full at ${ruleTable.slots} rules` : "Append an unconditional rule, then narrow it below"}
        onClick={add}
      >
        <PlusIcon size={12} />
        Add rule
      </Button>

      <MoveLayerRules rules={rules} numLayers={numLayers} nameOf={nameOf} onRules={setRules} />

      {rule && selected !== null && (
        <RuleEditor
          rule={rule}
          number={selected + 1}
          edit={(next) => edit(selected, next)}
          onClose={() => setSelectedRule(null)}
          leds={ledOptions}
          ledName={ledName}
          numLayers={numLayers}
          nameOf={nameOf}
          nodes={nodes}
        />
      )}

      {/* The rules being edited are in the draft: Send writes them with everything else, Live after a pause. */}
      {dirty && (
        <div className="mt-2 flex justify-end">
          <Button variant="ghost" disabled={busyOf(state).lightingBusy} onClick={() => io.resetRules()}>
            {term("lighting.revert")}
          </Button>
        </div>
      )}
    </div>
  );
}

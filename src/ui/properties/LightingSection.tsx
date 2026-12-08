// Layout properties' RGB Lighting tab (ADR 0016, 0068): the background, and
// under Advanced, closed: where the board's status setups are (Flows), the
// condition rules and what the firmware lights on its own. How layers light is
// the Layer lights tab. Each key's own light, status
// lights and battery bars included, is set on the key, in the key editor's RGB
// Lighting tab.

import { useState } from "react";
import { BackgroundPanel } from "../lighting/BackgroundPanel";
import { ConditionalRulesPanel } from "../lighting/ConditionalRulesPanel";
import { FirmwareRulesPanel } from "../lighting/FirmwareRulesPanel";
import { StatusSetupsInFlows } from "../lighting/StatusSetupsInFlows";
import { ChevronDownIcon } from "../icons";
import { useWorkbench } from "../state";
import { useCapabilities } from "../use-capabilities";
import { cx } from "../kit";

export function LightingSection() {
  const { state } = useWorkbench();
  const capabilities = useCapabilities();
  const rules = capabilities.has("lighting.rules");
  const firmware = capabilities.has("lighting.compiled");
  const [advanced, setAdvanced] = useState(false);
  const count = state.want.runtimeConditionalScenes.length;

  return (
    <div className="flex flex-col gap-4">
      <BackgroundPanel />
      {(rules || firmware) && (
        <div className="border-t border-line-soft pt-3">
          <button
            type="button"
            aria-expanded={advanced}
            onClick={() => setAdvanced(!advanced)}
            className="flex cursor-pointer items-center gap-1.5 text-body font-semibold text-mute hover:text-ink"
          >
            <ChevronDownIcon size={13} className={cx("transition-transform", !advanced && "-rotate-90")} />
            Advanced{count > 0 ? ` · ${count} rule${count === 1 ? "" : "s"}` : ""}
          </button>
          {advanced && (
            <div className="mt-3 flex flex-col gap-4 [&>*+*]:border-t [&>*+*]:border-line-soft [&>*+*]:pt-4">
              {rules && <StatusSetupsInFlows />}
              {rules && <ConditionalRulesPanel />}
              {firmware && <FirmwareRulesPanel />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

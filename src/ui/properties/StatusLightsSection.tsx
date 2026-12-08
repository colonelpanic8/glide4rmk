// Layout properties' Status lights tab (ADR 0068): lights that follow a
// condition (a lock, the battery, a connection, a layer). The board's status
// setups in Flows where it has them, the rules you set (in the draft until
// Send), and what the firmware lights on its own, read-only. Removing them all
// at once is the Overview's Clear…; one rule is removed in its editor.

import { ConditionalRulesPanel } from "../lighting/ConditionalRulesPanel";
import { FirmwareRulesPanel } from "../lighting/FirmwareRulesPanel";
import { StatusSetupsInFlows } from "../lighting/StatusSetupsInFlows";
import { useCapabilities } from "../use-capabilities";

export function StatusLightsSection() {
  const capabilities = useCapabilities();
  const rules = capabilities.has("lighting.rules");
  const firmware = capabilities.has("lighting.compiled");
  if (!rules && !firmware) return null;
  return (
    <div className="flex flex-col gap-4 [&>*+*]:border-t [&>*+*]:border-line-soft [&>*+*]:pt-4" data-status-lights>
      {rules && <StatusSetupsInFlows />}
      {rules && <ConditionalRulesPanel />}
      {firmware && <FirmwareRulesPanel />}
    </div>
  );
}

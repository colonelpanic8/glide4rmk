// Where the Status lights tab points to the status setups that are Flows
// (ADR 0035): offered on a board with MoErgo's Magic layer and lighting rules
// (ADR 0054), a button that opens Flows at "Looks & lighting".

import { openFlows } from "../flows/store";
import { MarqueeIcon } from "../icons";
import { Button, SectionLabel } from "../kit";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { useOffer } from "../use-capabilities";

export const LIGHTING_FLOWS = "Looks & lighting";

export function StatusSetupsInFlows() {
  const { bundle } = useWorkbench();
  const term = useTerms();
  const offered = useOffer("lighting.statusSetups").offered;
  const board = bundle.boardProfile?.name ?? bundle.model.name;
  if (!offered) return null;
  return (
    <div>
      <SectionLabel>{term("lighting.statusSetups")}</SectionLabel>
      <Button className="mt-2 w-full" onClick={() => openFlows(LIGHTING_FLOWS)}>
        <MarqueeIcon size={12} /> {term("lighting.setupsInFlows", { board })}
      </Button>
    </div>
  );
}

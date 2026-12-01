// How screens ask what the connected keyboard can do: by capability id, never
// by probing the firmware or testing a nullable field; and what they offer,
// when that needs more than one capability or a fact of the board (ADR 0054).

import { useMemo } from "react";
import { firmwareFactsOf, offer, resolveCapabilities } from "../capabilities";
import type { Capability, CapabilityId, CapabilitySet, Offered, OfferId, TableCapability, TableCapabilityId } from "../capabilities";
import { offerFactsOf } from "../model/boards";
import { useWorkbench } from "./state";

/** The capabilities of the connected keyboard. They are resolved from what
 *  connecting found out, so they stay the same for the whole session. */
export function useCapabilities(): CapabilitySet {
  const { bundle } = useWorkbench();
  return useMemo(() => resolveCapabilities(firmwareFactsOf(bundle)), [bundle]);
}

/** One capability, or `undefined` when the firmware lacks it. A table
 *  capability comes with its slot count. */
export function useCapability(id: TableCapabilityId): TableCapability | undefined;
export function useCapability(id: CapabilityId): Capability | undefined;
export function useCapability(id: CapabilityId): Capability | undefined {
  return useCapabilities().get(id);
}

/** Whether this keyboard, board and session offer `id`, and if not, what is missing. */
export function useOffer(id: OfferId): Offered {
  const { bundle } = useWorkbench();
  const capabilities = useCapabilities();
  return useMemo(
    () => offer(id, { capabilities, board: offerFactsOf(bundle.boardProfile), connected: bundle.session.kind !== "offline" }),
    [id, capabilities, bundle.boardProfile, bundle.session.kind],
  );
}

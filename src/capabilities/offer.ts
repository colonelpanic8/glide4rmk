// What a screen offers (ADR 0054): a capability the firmware has is often not
// enough on its own. An offer names everything it needs from three layers: the
// firmware (capabilities), the board (facts from its profile) and the session
// (connected or a file). `offer` answers yes, or no with the first thing missing,
// so a screen hides the section or greys a control and says why in its own words.
// Pure and self-contained: the board's facts come in as flags.

import type { CapabilityId, CapabilitySet } from "./types";

/** What a board's profile brings to an offer (`offerFactsOf` in `model/boards/`). */
export interface BoardOfferFacts {
  /** MoErgo's Magic layer with its status lights (ADR 0035). */
  magicLayer: boolean;
  /** A trusted route to this board's firmware releases. */
  firmwareUpdates: boolean;
}

export interface OfferContext {
  capabilities: Pick<CapabilitySet, "has">;
  board: BoardOfferFacts;
  /** A keyboard on the other end, not a layout file. */
  connected: boolean;
}

interface OfferRule {
  /** Capabilities it needs, all of them. */
  needs: readonly CapabilityId[];
  /** A fact of the board it needs. */
  board?: keyof BoardOfferFacts;
  /** Whether it needs a keyboard on the other end. */
  connected?: true;
}

/** Everything a screen offers that needs more than one capability, or more than the firmware. */
export const OFFERS = {
  /** Device: the Bluetooth profiles and Follow the cable, settings of a keyboard on the other end (ADR 0056). */
  "device.bluetooth": { needs: ["bluetooth"], connected: true },
  /** Device: the peripheral halves' state. */
  "device.peripherals": { needs: ["split"], connected: true },
  /** Device: the split link's latency over Bluetooth. */
  "device.splitLatency": { needs: ["split", "bluetooth"], connected: true },
  /** Device: install a newer firmware. */
  "device.firmwareUpdate": { needs: [], board: "firmwareUpdates", connected: true },
  /** RGB Lighting: the board's status setups, which are Flows (ADR 0035). */
  "lighting.statusSetups": { needs: ["lighting.rules"], board: "magicLayer" },
} as const satisfies Record<string, OfferRule>;

export type OfferId = keyof typeof OFFERS;

/** Why something is not offered: the first thing it needs that is missing. */
export type OfferMissing =
  | { kind: "capability"; id: CapabilityId }
  | { kind: "board"; fact: keyof BoardOfferFacts }
  | { kind: "connection" };

export type Offered = { offered: true } | { offered: false; missing: OfferMissing };

export function offer(id: OfferId, context: OfferContext): Offered {
  const rule: OfferRule = OFFERS[id];
  if (rule.connected && !context.connected) return { offered: false, missing: { kind: "connection" } };
  const absent = rule.needs.find((need) => !context.capabilities.has(need));
  if (absent) return { offered: false, missing: { kind: "capability", id: absent } };
  if (rule.board && !context.board[rule.board]) return { offered: false, missing: { kind: "board", fact: rule.board } };
  return { offered: true };
}

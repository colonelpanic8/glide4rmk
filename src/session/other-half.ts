// Whether a split keyboard's other half shows the lights the keyboard holds,
// from the firmware's replication status (`GetLightingReplicaStatus`): the
// half the host talks to stores the lights and passes them on to the other.

import type { LightingReplicaStatus } from "../vendor/rynk-wasm/rynk_wasm";
import type { OtherHalf } from "./types";
import { isUnsupportedError } from "./unsupported";

/** What the status says of the other half; null when the keyboard has no other half to pass lights to. */
export function otherHalfOf(status: LightingReplicaStatus): OtherHalf | null {
  const machine = status.replication;
  if (!machine) return null;
  if (!machine.link_up) return "unlinked";
  const passedOn = machine.health === "Healthy" && !machine.durable_dirty && !machine.awaiting_ack;
  return passedOn ? "current" : "behind";
}

/** The other half's state, or null where the keyboard does not say (firmware without the command). */
export async function readOtherHalf(read: () => Promise<LightingReplicaStatus>): Promise<OtherHalf | null> {
  try {
    return otherHalfOf(await read());
  } catch (error) {
    if (isUnsupportedError(error)) return null;
    throw error;
  }
}

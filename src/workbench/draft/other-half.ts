// After lights reach a split keyboard, the half the host talks to passes them
// on to the other. Whether it did is the keyboard's to say (its replication
// status, `session.lighting.otherHalf`): asked a few times while it settles,
// and kept in `state.device.otherHalf` for the connection chip to show.

import type { RynkSession } from "../../session/types";
import type { OtherHalf } from "../../model/device-state";
import type { WorkbenchDispatch } from "../io";

/** How often, and for how long, the other half is asked about after a send.
 *  Passing lights on takes the keyboard well under a second when it works;
 *  this leaves room for a slow link before saying it did not. */
const ASK_EVERY_MS = 250;
const ASK_FOR_MS = 4000;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** What the other half settles on: asked until it is current, or the keyboard
 *  does not say, or the time is up; null when it cannot be read. */
export async function settledOtherHalf(session: RynkSession): Promise<OtherHalf | null> {
  let last: OtherHalf | null = null;
  for (let waited = 0; ; waited += ASK_EVERY_MS) {
    try {
      last = await session.lighting.otherHalf();
    } catch {
      return null;
    }
    if (last === null || last === "current" || waited >= ASK_FOR_MS) return last;
    await pause(ASK_EVERY_MS);
  }
}

/** Ask, and keep what the other half settles on for the screens. */
export async function checkOtherHalf(session: RynkSession, dispatch: WorkbenchDispatch): Promise<OtherHalf | null> {
  const otherHalf = await settledOtherHalf(session);
  dispatch({ type: "otherHalfChecked", otherHalf });
  return otherHalf;
}

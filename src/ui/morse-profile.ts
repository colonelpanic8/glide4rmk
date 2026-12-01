// A timing profile in a few words, and the decision modes with the words the editors show.

import type { MorseMode, MorseProfile } from "../model/action-types";
import { MORSE_MODE_IDS } from "../model/morse-timing";

export function morseProfileSummary(profile: MorseProfile): string {
  const parts: string[] = [];
  if (profile.hold_timeout_ms !== undefined) parts.push(`${profile.hold_timeout_ms} ms hold`);
  if (profile.prior_idle_time_ms !== undefined) parts.push(`${profile.prior_idle_time_ms} ms idle`);
  if (profile.mode !== undefined) parts.push(modeLabel(profile.mode));
  if (profile.opposite_hand_hold === true) parts.push("opposite-hand hold");
  if (profile.unilateral_tap === true) parts.push("unilateral tap");
  if (profile.enable_flow_tap === true) parts.push("flow tap");
  return parts.join(" · ") || "inherits global defaults";
}

/** Every morse decision mode, with the label the editors show. */
export const MORSE_MODES: ReadonlyArray<{ id: MorseMode; label: string }> = MORSE_MODE_IDS.map((id) => ({ id, label: modeLabel(id) }));

/** A mode as the editors and summaries write it: PermissiveHold → Permissive hold. */
export function modeLabel(mode: MorseMode): string {
  const words = mode.replace(/([a-z])([A-Z])/g, "$1 $2");
  return words.charAt(0) + words.slice(1).toLowerCase();
}

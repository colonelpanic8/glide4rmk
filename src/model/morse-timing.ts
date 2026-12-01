// A tap-hold timing (a profile's, a tap pattern's own) field by field: which
// fields hold milliseconds, which are switches, the decision modes, and the
// one rule between them. Every editor, the Flows' set_timing_profile and the
// summaries read the fields from here, so a field is named once. Pure.

import type { MorseMode, MorseProfile } from "./action-types";

/** The fields in milliseconds; left out, the keyboard's default. */
export const TIMING_MILLIS = ["hold_timeout_ms", "gap_timeout_ms", "quick_tap_timeout_ms", "prior_idle_time_ms"] as const satisfies readonly (keyof MorseProfile)[];

/** The fields that are on or off; left out, the keyboard's default. */
export const TIMING_SWITCHES = ["unilateral_tap", "opposite_hand_hold", "enable_flow_tap", "retro_tap", "hold_trigger_on_release"] as const satisfies readonly (keyof MorseProfile)[];

export type TimingMillis = (typeof TIMING_MILLIS)[number];
export type TimingSwitch = (typeof TIMING_SWITCHES)[number];

/** How a tap-hold decides, in the order the editors list them. */
export const MORSE_MODE_IDS: readonly MorseMode[] = ["Normal", "PermissiveHold", "HoldOnOtherPress", "TapUnlessInterrupted"];

/** The two switches that decide the same thing the opposite way: turning one on clears the other. */
const EXCLUSIVE: Partial<Record<TimingSwitch, TimingSwitch>> = { unilateral_tap: "opposite_hand_hold", opposite_hand_hold: "unilateral_tap" };

/** The timing with one switch set (undefined: the default); one that excludes another clears it. */
export function withSwitch(timing: MorseProfile, key: TimingSwitch, value: boolean | undefined): MorseProfile {
  const next = { ...timing, [key]: value };
  const other = EXCLUSIVE[key];
  if (value === true && other) next[other] = undefined;
  return next;
}

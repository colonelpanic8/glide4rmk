// A tap-hold timing profile by its name, as a Flow sets one: the profile with
// that name gets this timing, or a new one is made in the first free slot. The
// timing is the whole profile: a field left out follows the keyboard's
// default. Field names and values are checked, so a script that spells one
// wrong is told which. Pure.

import type { MorseMode, MorseProfile } from "../model/action-types";
import { emptyMorseProfile } from "../model/slots";
import { MORSE_MODE_IDS, TIMING_MILLIS, TIMING_SWITCHES, type TimingMillis, type TimingSwitch } from "../model/morse-timing";
import { createBehavior, setBehavior } from "./behaviors";
import { failed, type Operation } from "./types";


/** The timing as the keyboard stores it, or why it cannot be. */
export function readTiming(raw: unknown): MorseProfile | string {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return "the timing has to be an object";
  const timing = emptyMorseProfile();
  for (const [field, value] of Object.entries(raw)) {
    if (value === null || value === undefined) continue;
    if ((TIMING_MILLIS as readonly string[]).includes(field)) {
      if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 65535) return `${field} has to be a whole number of milliseconds`;
      timing[field as TimingMillis] = value as number;
    } else if ((TIMING_SWITCHES as readonly string[]).includes(field)) {
      if (typeof value !== "boolean") return `${field} has to be true or false`;
      timing[field as TimingSwitch] = value;
    } else if (field === "mode") {
      if (!MORSE_MODE_IDS.includes(value as MorseMode)) return `mode has to be one of ${MORSE_MODE_IDS.join(", ")}`;
      timing.mode = value as MorseMode;
    } else {
      return `there is no timing field called ${field} (there are ${[...TIMING_MILLIS, ...TIMING_SWITCHES, "mode"].join(", ")})`;
    }
  }
  return timing;
}

export const setTimingProfile: Operation<{ name: string; timing: unknown }> = {
  name: "set_timing_profile",
  description: "Gives the tap-hold timing profile with this name this timing, or adds one with it in the first free slot.",
  inputs: [
    { name: "name", kind: "string", description: "The profile's name, which tap-hold keys use." },
    { name: "timing", kind: "value", description: "Its timing: hold_timeout_ms, mode … ; a field left out follows the keyboard's default." },
  ],
  run(image, { name, timing }, facts) {
    const value = readTiming(timing);
    if (typeof value === "string") return failed(`${name}: ${value}`);
    const slot = (image.morseProfiles ?? []).find((entry) => entry?.name === name.trim())?.index;
    return slot === undefined
      ? createBehavior.run(image, { kind: "profiles", value, name: name.trim() }, facts)
      : setBehavior.run(image, { kind: "profiles", slot, value }, facts);
  },
};

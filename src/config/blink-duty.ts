// A blink's duty in a layout file. The file's reader refuses a duty above 100,
// but a TOML file saved before exports clamped may hold one (an older GLIDE4RMK
// stored the duty out of 255, so 128 was "half"). The firmware runs any duty of
// 100 or more lit throughout (`blinkDuty`, model/lighting/effect.ts), so such a
// blink already looked lit throughout on the keyboard: reading it as 100 keeps
// what it did, and the import says so. Pure.

import { parse } from "smol-toml";
import { BLINK_DUTY_MAX } from "../model/lighting/effect";
import type { ImportNote } from "./document";

/** One blink in the file whose duty is above 100. */
interface HighDuty {
  location: string;
  duty: number;
}

type Table = Record<string, unknown>;
const tables = (value: unknown): Table[] =>
  Array.isArray(value) ? value.filter((item): item is Table => typeof item === "object" && item !== null) : [];
const high = (duty: unknown): duty is number => typeof duty === "number" && Number.isInteger(duty) && duty > BLINK_DUTY_MAX;

function highDuties(text: string): HighDuty[] {
  let lighting: unknown;
  try {
    lighting = (parse(text) as Table).lighting;
  } catch {
    return []; // not TOML (MoErgo JSON has no duty), or broken: the reader says why
  }
  if (typeof lighting !== "object" || lighting === null) return [];
  const { scene, conditional_scene: rules } = lighting as Table;
  return [
    ...tables(scene).flatMap(({ layer, led, duty }) => (high(duty) ? [{ location: `layer ${String(layer)}, LED ${String(led)}`, duty }] : [])),
    ...tables(rules).flatMap(({ led, duty }, index) => (high(duty) ? [{ location: `rule ${index + 1}, LED ${String(led)}`, duty }] : [])),
  ];
}

const DUTY = /\bduty(\s*=\s*)(\d+)\b/g;

/** `text` with each blink's duty above 100 read as 100, with a note for each.
 *  Unchanged, with no notes, when none is above 100. Throws, naming the blink,
 *  when a duty above 100 is written in a way it cannot be changed in place. */
export function withFileBlinkDuties(text: string): { text: string; notes: ImportNote[] } {
  const found = highDuties(text);
  if (found.length === 0) return { text, notes: [] };
  let replaced = 0;
  const clamped = text.replace(DUTY, (whole, equals: string, digits: string) => {
    if (Number(digits) <= BLINK_DUTY_MAX) return whole;
    replaced += 1;
    return `duty${equals}${BLINK_DUTY_MAX}`;
  });
  if (replaced !== found.length) {
    const [first] = found;
    throw new Error(
      `The blink at ${first.location} cannot be opened: its duty ${first.duty} is above ${BLINK_DUTY_MAX}, and it is not written as one "duty = …" line. Set it to ${BLINK_DUTY_MAX} in the file.`,
    );
  }
  return {
    text: clamped,
    notes: found.map(({ location, duty }) => ({
      approximated: true,
      location,
      message: `Lit throughout, as the keyboard already showed it: the blink's duty ${duty} is above ${BLINK_DUTY_MAX}, which a file saved before GLIDE4RMK clamped it may hold, so it is read as ${BLINK_DUTY_MAX}.`,
    })),
  };
}

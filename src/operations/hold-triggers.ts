// Which keys can make a tap-hold a hold (RMK's positional hold triggers): a
// profile's keys set with its timing by update_behavior and add_behavior, and
// any profile's, or the board default's, by set_hold_triggers. The keyboard
// keeps them in one table the profiles share; it has to fit. Pure.

import type { MatrixPosition } from "../model/action-types";
import { holdTriggerProblem, withHoldTriggers } from "../model/hold-triggers";
import { DEFAULT_TAP_HOLD_PROFILE } from "../model/morse";
import type { KeyboardImage } from "../sync/image";
import { failed, type InputField, type Operation, type OperationFacts } from "./types";

export const HOLD_TRIGGERS_FIELD: InputField = {
  name: "holdTriggers",
  kind: "value",
  list: true,
  optional: true,
  description: "Profiles only: the keys ({ row, col }) that can make it a hold; none lets the board default decide. Left out keeps them.",
};

/** A key's place, or why the value is not one. */
function placeOf(value: unknown): MatrixPosition | string {
  const { row, col } = (value ?? {}) as Partial<MatrixPosition>;
  return Number.isInteger(row) && Number.isInteger(col) && (row as number) >= 0 && (col as number) >= 0 ? { row: row as number, col: col as number } : "a key is { row, col }";
}

/** The image with this profile's hold-trigger keys, or why it cannot be. */
export function withProfileHoldTriggers(image: KeyboardImage, profile: number, keys: readonly unknown[], facts: OperationFacts): KeyboardImage | string {
  const places: MatrixPosition[] = [];
  for (const key of keys) {
    const place = placeOf(key);
    if (typeof place === "string") return place;
    places.push(place);
  }
  const table = image.holdTriggerPositions;
  const problem = holdTriggerProblem(table ?? [], profile, places, table ? facts.holdTriggerCapacity : null);
  if (problem) return problem;
  return table ? { ...image, holdTriggerPositions: withHoldTriggers(table, profile, places) } : image;
}

export const setHoldTriggers: Operation<{ profile?: string; keys: unknown[] }> = {
  name: "set_hold_triggers",
  description: "Sets which keys can make a tap-hold a hold: a profile's, by its name, or the board default's.",
  inputs: [
    { name: "profile", kind: "string", optional: true, description: "The profile's name; left out sets the board default, which profiles without keys follow." },
    { name: "keys", kind: "value", list: true, description: "The keys ({ row, col }); none lets every key (the board default) or the board default (a profile)." },
  ],
  run(image, { profile, keys }, facts) {
    const wanted = profile?.trim();
    const slot = wanted ? (image.morseProfiles ?? []).find((entry) => entry?.name === wanted)?.index : DEFAULT_TAP_HOLD_PROFILE;
    if (slot === undefined) return failed(`There is no profile called ${wanted}`);
    const next = withProfileHoldTriggers(image, slot, keys, facts);
    return typeof next === "string" ? failed(next) : { ok: true, image: next };
  },
};

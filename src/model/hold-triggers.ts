// Which keys can make a tap-hold a hold (RMK's positional hold triggers): one
// table the keyboard keeps for every profile, each entry a profile and a key.
// A profile with none follows the board default (profile 255); a board default
// with none lets every key. The table has a fixed number of entries, shared by
// all profiles. Pure.

import type { KeyAction, MatrixPosition, MorseHoldTriggerPosition } from "./action-types";
import { handAt, handKeys, type Hand, type KeyGroups } from "./boards/key-groups";

const placeOf = ({ row, col }: MatrixPosition): string => `${row}:${col}`;

/** The keys that can make this profile's tap-holds a hold, in the table's order. */
export function holdTriggersOf(positions: readonly MorseHoldTriggerPosition[], profile: number): MatrixPosition[] {
  return positions.filter((position) => position.profile === profile).map(({ row, col }) => ({ row, col }));
}

/** The table with one profile's keys replaced (each key once), the other profiles' kept. */
export function withHoldTriggers(positions: readonly MorseHoldTriggerPosition[], profile: number, keys: readonly MatrixPosition[]): MorseHoldTriggerPosition[] {
  const seen = new Set<string>();
  const own = keys.filter((key) => !seen.has(placeOf(key)) && seen.add(placeOf(key)));
  return positions.filter((position) => position.profile !== profile).concat(own.map(({ row, col }) => ({ profile, row, col })));
}

/** The keys with one added or, when it is there, taken out. */
export function toggledKey(keys: readonly MatrixPosition[], key: MatrixPosition): MatrixPosition[] {
  return keys.some((other) => placeOf(other) === placeOf(key)) ? keys.filter((other) => placeOf(other) !== placeOf(key)) : [...keys, { row: key.row, col: key.col }];
}

/** Whether the two lists hold the same keys, in any order. */
export function sameKeys(a: readonly MatrixPosition[], b: readonly MatrixPosition[]): boolean {
  const places = new Set(a.map(placeOf));
  return a.length === b.length && b.every((key) => places.has(placeOf(key)));
}

/** Why the table cannot hold this profile's keys (it has `capacity` entries in all), or null. */
export function holdTriggerProblem(positions: readonly MorseHoldTriggerPosition[], profile: number, keys: readonly MatrixPosition[], capacity: number | null): string | null {
  if (keys.length === 0) return null;
  if (capacity === null) return "This keyboard cannot limit which keys make a hold";
  const others = positions.filter((position) => position.profile !== profile).length;
  const room = capacity - others;
  return keys.length > room ? `Only ${room} more key${room === 1 ? "" : "s"} fit: the keyboard keeps ${capacity} for every profile together` : null;
}

/** The hand opposite the keys that use this profile, when they are all on one hand; null otherwise. */
export function otherHandOf(layers: readonly (readonly KeyAction[])[], cols: number, groups: KeyGroups, profile: number): Hand | null {
  const hands = new Set<Hand>();
  for (const layer of layers) {
    layer.forEach((action, offset) => {
      if (typeof action !== "object" || action === null || !("TapHold" in action) || action.TapHold[2] !== profile) return;
      const hand = handAt(groups, Math.floor(offset / cols), offset % cols);
      if (hand) hands.add(hand);
    });
  }
  if (hands.size !== 1) return null;
  return hands.has("left") ? "right" : "left";
}

/** The keys a hand types with, the letters and its thumbs: what "the other hand" picks. They fit
 *  where a whole hand would not (a Glove80 hand has 40 keys; its RMK build keeps 32 for every profile). */
export function typingKeys(groups: KeyGroups, hand: Hand): MatrixPosition[] {
  return handKeys(groups, hand, ["letters", "thumbs"]);
}

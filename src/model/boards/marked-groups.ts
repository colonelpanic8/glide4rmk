// Key groups the person marks (ADR 0057), for a board the registry does not
// know: which keys are the letters, the home row, the thumbs, the number,
// function and bottom rows. A mark names matrix places only; the hand and
// finger a Flow reads (`KeyGroups`) follow from where each key sits: left of
// the board's middle is the left hand, and fingers are counted from each
// hand's outer edge. A board whose profile has groups keeps its own; marks are
// for the rest. Pure.

import { KEY_GROUP_NAMES, type Finger, type Hand, type KeyGroupName, type KeyGroups, type KeySpot } from "./key-groups";

export interface MarkedPlace {
  row: number;
  col: number;
}

/** The keys marked for each group; a group not marked is absent. */
export type MarkedKeyGroups = Partial<Record<KeyGroupName, readonly MarkedPlace[]>>;

/** A key as these rules need it: its matrix place and where its centre sits, in key units. */
export interface PlacedKey extends MarkedPlace {
  x: number;
  y: number;
}

const same = (a: MarkedPlace, b: MarkedPlace) => a.row === b.row && a.col === b.col;

/** The marks with one group set to these keys (each once, in the order given); none clears it. */
export function withGroupMarked(marks: MarkedKeyGroups, name: KeyGroupName, keys: readonly MarkedPlace[]): MarkedKeyGroups {
  const unique = keys.filter((key, index) => keys.findIndex((other) => same(key, other)) === index).map(({ row, col }) => ({ row, col }));
  const { [name]: _old, ...rest } = marks;
  return unique.length === 0 ? rest : { ...rest, [name]: unique };
}

/** Whether anything is marked. */
export const hasMarks = (marks: MarkedKeyGroups): boolean => KEY_GROUP_NAMES.some((name) => (marks[name]?.length ?? 0) > 0);

// The text a layout file keeps: `letters:0.1 0.2;thumbs:3.4`, groups in their
// usual order, each key as row.col.
const PLACE = /^(\d+)\.(\d+)$/;

export function writeMarkedGroups(marks: MarkedKeyGroups): string {
  return KEY_GROUP_NAMES.filter((name) => (marks[name]?.length ?? 0) > 0)
    .map((name) => `${name}:${marks[name]!.map(({ row, col }) => `${row}.${col}`).join(" ")}`)
    .join(";");
}

/** The marks a file's text names; what it does not understand is left out. */
export function readMarkedGroups(text: unknown): MarkedKeyGroups {
  if (typeof text !== "string") return {};
  let marks: MarkedKeyGroups = {};
  for (const part of text.split(";")) {
    const [name, keys = ""] = part.split(":");
    if (!(KEY_GROUP_NAMES as readonly string[]).includes(name.trim())) continue;
    const places = keys
      .trim()
      .split(/\s+/)
      .map((one) => one.match(PLACE))
      .filter((found): found is RegExpMatchArray => found !== null)
      .map((found) => ({ row: Number(found[1]), col: Number(found[2]) }));
    marks = withGroupMarked(marks, name.trim() as KeyGroupName, places);
  }
  return marks;
}

/** Fingers from a hand's outer edge for a row of up to six keys (an outer pinky column, pinky, ring, middle, two index). */
const ROW_FINGERS: readonly Finger[] = ["pinky", "pinky", "ring", "middle", "index", "index"];
/** The home row's fingers from the outer edge: one key each, pinky to index. */
const HOME_FINGERS: readonly Finger[] = ["pinky", "ring", "middle", "index"];

/** The finger for the `index`th key from the outer edge of a row of `count`;
 *  a short row is counted from the inner edge, so its keys keep their index fingers. */
function fingerAt(fingers: readonly Finger[], index: number, count: number): Finger {
  const fromOuter = count < fingers.length ? index + (fingers.length - count) : index;
  return fingers[Math.min(fromOuter, fingers.length - 1)];
}

/** The groups a Flow reads, from the marks and where the board's keys sit;
 *  null when nothing is marked. A marked place the board has no key for is left out. */
export function groupsFromMarks(marks: MarkedKeyGroups, keys: readonly PlacedKey[]): KeyGroups | null {
  if (!hasMarks(marks) || keys.length === 0) return null;
  const xs = keys.map(({ x }) => x);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const handOf = (key: PlacedKey): Hand => (key.x < middle ? "left" : "right");
  const placed = (name: KeyGroupName) =>
    (marks[name] ?? []).map((place) => keys.find((key) => same(key, place))).filter((key): key is PlacedKey => key !== undefined);
  // Reading order: left to right; the left hand's outer edge is its first key, the right hand's its last.
  const byX = (a: PlacedKey, b: PlacedKey) => a.x - b.x;

  const spotsOf = (row: readonly PlacedKey[], fingers: readonly Finger[] | "thumb"): KeySpot[] => {
    const left = row.filter((key) => handOf(key) === "left").sort(byX);
    const right = row.filter((key) => handOf(key) === "right").sort(byX);
    const finger = (hand: readonly PlacedKey[], fromOuter: number): Finger =>
      fingers === "thumb" ? "thumb" : fingerAt(fingers, fromOuter, hand.length);
    return [
      ...left.map((key, i) => ({ row: key.row, col: key.col, hand: "left" as const, finger: finger(left, i) })),
      ...right.map((key, i) => ({ row: key.row, col: key.col, hand: "right" as const, finger: finger(right, right.length - 1 - i) })),
    ];
  };
  /** A block of rows (letters, a number row): keys grouped by height, top row first, each in reading order. */
  const rows = (name: KeyGroupName): KeySpot[] => {
    const keysOf = placed(name);
    const heights = [...new Set(keysOf.map(({ y }) => Math.round(y)))].sort((a, b) => a - b);
    return heights.flatMap((height) => spotsOf(keysOf.filter(({ y }) => Math.round(y) === height), ROW_FINGERS));
  };

  return {
    letters: rows("letters"),
    home_row: spotsOf(placed("home_row"), HOME_FINGERS),
    thumbs: spotsOf(placed("thumbs"), "thumb"),
    numbers: rows("numbers"),
    function: rows("function"),
    bottom: rows("bottom"),
  };
}

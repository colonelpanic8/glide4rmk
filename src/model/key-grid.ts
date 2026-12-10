// A board's keys as rows and columns, to move a group of keys and keep its
// shape (the key clipboard, as GLIDE's `core/boards/keyGrid.js`). Main keys
// have a row and a column: the matrix rows that hold them, top to bottom, and
// the matrix columns that hold them, left to right, with the columns that hold
// only thumb keys left out, so the halves sit side by side and a group can
// cross from one hand to the other. Thumb keys keep their cluster: a hand and
// a thumb number. Which keys are thumbs comes from the board's key groups
// (`model/boards/`); a board without groups is its matrix. Pure.

import type { Hand, KeyGroups } from "./boards/key-groups";

export interface MatrixPlace {
  row: number;
  col: number;
}

/** Where a key sits: on the main grid, or a thumb of a hand's cluster. */
export type GridPlace = { row: number; col: number; hand?: Hand } | { thumb: number; hand: Hand };

/** Where a copied key sits relative to the top-left copied key: rows and
 *  columns away from it, or a thumb on its hand or the other one. */
export type RelativePlace = { row: number; col: number } | { thumb: number; side: "same" | "other" };

/** Semantic main-row names, top to bottom, from a board's key groups. */
export type GridRowName = "function" | "numbers" | "top" | "home" | "bottom-letters" | "bottom";

const ROW_ORDER: readonly GridRowName[] = ["function", "numbers", "top", "home", "bottom-letters", "bottom"];

export interface KeyGrid {
  /** Each key's place, by matrix `row,col`. */
  places: ReadonlyMap<string, GridPlace>;
  /** Each grid place's key: `row,col` of the grid, or `L3`/`R3` for a thumb. */
  keys: ReadonlyMap<string, MatrixPlace>;
  /** Semantic name of each main row, top to bottom; null for a plain matrix without groups. */
  rowNames: readonly (GridRowName | null)[] | null;
  rows: number;
  width: number;
}

const at = ({ row, col }: MatrixPlace) => `${row},${col}`;
const isThumb = (place: GridPlace): place is { thumb: number; hand: Hand } => "thumb" in place;
const thumbAt = (hand: Hand, thumb: number) => `${hand === "left" ? "L" : "R"}${thumb}`;
const other = (hand: Hand): Hand => (hand === "left" ? "right" : "left");

/** Semantic row name for each matrix row in a board's key groups. */
function groupRowNames(groups: KeyGroups): Map<number, GridRowName> {
  const names = new Map<number, GridRowName>();
  for (const spot of groups.function) names.set(spot.row, "function");
  for (const spot of groups.numbers) names.set(spot.row, "numbers");
  const letterRows: number[] = [];
  for (const spot of groups.letters) if (!letterRows.includes(spot.row)) letterRows.push(spot.row);
  const letterNames: readonly GridRowName[] = ["top", "home", "bottom-letters"];
  letterRows.forEach((row, i) => {
    if (i < letterNames.length) names.set(row, letterNames[i]);
  });
  for (const spot of groups.bottom) names.set(spot.row, "bottom");
  return names;
}

/** The grid of a board: every matrix place a key (a board without groups), or
 *  the keys its groups name, main rows ordered by semantic row name. */
export function keyGrid(matrix: { rows: number; cols: number }, groups?: KeyGroups | null): KeyGrid {
  const thumbs = groups?.thumbs ?? [];
  const hands = new Map<string, Hand>();
  const mains: MatrixPlace[] = [];
  if (groups) {
    for (const spot of Object.values(groups).flat()) {
      if (spot.finger === "thumb" || hands.has(at(spot))) continue;
      hands.set(at(spot), spot.hand);
      mains.push({ row: spot.row, col: spot.col });
    }
  } else {
    for (let row = 0; row < matrix.rows; row += 1) for (let col = 0; col < matrix.cols; col += 1) mains.push({ row, col });
  }
  const byName = groups ? groupRowNames(groups) : null;
  const rank = (row: number) => {
    const name = byName?.get(row);
    return name === undefined ? ROW_ORDER.length : ROW_ORDER.indexOf(name);
  };
  const rows = [...new Set(mains.map((key) => key.row))].sort((a, b) => rank(a) - rank(b) || a - b);
  const rowNames = byName ? rows.map((row) => byName.get(row) ?? null) : null;
  const cols = [...new Set(mains.map((key) => key.col))].sort((a, b) => a - b);
  const places = new Map<string, GridPlace>();
  const keys = new Map<string, MatrixPlace>();
  for (const key of mains) {
    const place: GridPlace = { row: rows.indexOf(key.row), col: cols.indexOf(key.col), hand: hands.get(at(key)) };
    places.set(at(key), place);
    keys.set(at(place as MatrixPlace), key);
  }
  for (const hand of ["left", "right"] as const) {
    thumbs.filter((spot) => spot.hand === hand).forEach((spot, thumb) => {
      places.set(at(spot), { thumb, hand });
      keys.set(thumbAt(hand, thumb), { row: spot.row, col: spot.col });
    });
  }
  return { places, keys, rowNames, rows: rows.length, width: cols.length };
}

/** The top-left of these keys: the highest main row, then the leftmost key on
 *  it; with only thumb keys, the first one. Undefined when none is a key. */
function anchorOf(grid: KeyGrid, keys: readonly MatrixPlace[]): { key: MatrixPlace; place: GridPlace } | undefined {
  const placed = keys.flatMap((key) => {
    const place = grid.places.get(at(key));
    return place ? [{ key, place }] : [];
  });
  const mains = placed.filter(({ place }) => !isThumb(place)) as { key: MatrixPlace; place: { row: number; col: number } }[];
  mains.sort((a, b) => a.place.row - b.place.row || a.place.col - b.place.col);
  return mains[0] ?? placed[0];
}

/** Each key's place relative to the top-left one, in their order; null for a
 *  key that is not on the board. */
export function relativePlaces(grid: KeyGrid, keys: readonly MatrixPlace[]): (RelativePlace | null)[] {
  const anchor = anchorOf(grid, keys);
  return keys.map((key) => {
    const place = grid.places.get(at(key));
    if (!place || !anchor) return null;
    if (isThumb(place)) return { thumb: place.thumb, side: place.hand === anchor.place.hand ? "same" : "other" };
    if (isThumb(anchor.place)) return null;
    return { row: place.row - anchor.place.row, col: place.col - anchor.place.col };
  });
}

/** Why a key has no place: off an edge, taller or wider than the board, no key there, no such thumb. */
export type Off = "left" | "right" | "up" | "down" | "tall" | "wide" | "gap" | "thumb";

export interface LandingOptions {
  /** Translates a source board's thumb index to the destination board's, or
   *  `undefined` when that thumb has no counterpart on the destination board. */
  thumb?: (thumb: number) => number | undefined;
}

export type Landing =
  | { ok: true; keys: MatrixPlace[] }
  | { ok: false; reason: "target" }
  | { ok: false; reason: "thumb-target" }
  | { ok: false; reason: "off"; off: Off[]; total: number };

/** Where keys placed relative to the top-left one land when it goes on `to`:
 *  every main key keeps its row and column distance, every thumb key goes to
 *  the same (or mapped) thumb on the hand the group lands on. All or nothing. */
export function landing(grid: KeyGrid, relative: readonly RelativePlace[], to: MatrixPlace, options?: LandingOptions): Landing {
  const target = grid.places.get(at(to));
  if (!target) return { ok: false, reason: "target" };
  const mainPlaces = relative.filter((place): place is { row: number; col: number } => !("thumb" in place));
  if (mainPlaces.length > 0 && isThumb(target)) return { ok: false, reason: "thumb-target" };
  const tooTall =
    mainPlaces.length > 0 &&
    Math.max(...mainPlaces.map((p) => p.row)) - Math.min(...mainPlaces.map((p) => p.row)) + 1 > grid.rows;
  const tooWide =
    mainPlaces.length > 0 &&
    Math.max(...mainPlaces.map((p) => p.col)) - Math.min(...mainPlaces.map((p) => p.col)) + 1 > grid.width;
  const keys: MatrixPlace[] = [];
  const off: Off[] = [];
  for (const place of relative) {
    if ("thumb" in place) {
      const hand = target.hand ?? "left";
      const mapped = options?.thumb ? options.thumb(place.thumb) : place.thumb;
      const there = mapped === undefined ? undefined : grid.keys.get(thumbAt(place.side === "same" ? hand : other(hand), mapped));
      if (there) keys.push(there);
      else off.push("thumb");
      continue;
    }
    const { row: r, col: c } = target as { row: number; col: number };
    const row = r + place.row;
    const col = c + place.col;
    const rowOff: Off | null = row < 0 ? (tooTall ? "tall" : "up") : row >= grid.rows ? (tooTall ? "tall" : "down") : null;
    const colOff: Off | null = col < 0 ? (tooWide ? "wide" : "left") : col >= grid.width ? (tooWide ? "wide" : "right") : null;
    const way = rowOff === "tall" ? rowOff : colOff === "wide" ? colOff : (rowOff ?? colOff);
    const there = way ? undefined : grid.keys.get(`${row},${col}`);
    if (there) keys.push(there);
    else off.push(way ?? "gap");
  }
  return off.length > 0 ? { ok: false, reason: "off", off, total: relative.length } : { ok: true, keys };
}

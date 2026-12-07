import { describe, expect, it } from "vitest";
import { groupsFromMarks, hasMarks, readMarkedGroups, withGroupMarked, writeMarkedGroups, type PlacedKey } from "./marked-groups";

// A plain 36: three rows of five per hand (cols 0-4 left, 5-9 right) and three thumbs a side.
const PLAIN36: PlacedKey[] = [
  ...[0, 1, 2].flatMap((row) => Array.from({ length: 10 }, (_, col) => ({ row, col, x: col + (col >= 5 ? 2 : 0), y: row }))),
  ...Array.from({ length: 6 }, (_, i) => ({ row: 3, col: i + 2, x: i + 2 + (i >= 3 ? 2 : 0), y: 3.5 })),
];
const at = (row: number, col: number) => ({ row, col });

describe("key groups the person marks", () => {
  it("sets, replaces and clears one group, each key once", () => {
    let marks = withGroupMarked({}, "thumbs", [at(3, 2), at(3, 2), at(3, 3)]);
    expect(marks).toEqual({ thumbs: [at(3, 2), at(3, 3)] });
    marks = withGroupMarked(marks, "home_row", [at(1, 0)]);
    marks = withGroupMarked(marks, "thumbs", []);
    expect(marks).toEqual({ home_row: [at(1, 0)] });
    expect(hasMarks({})).toBe(false);
    expect(hasMarks(marks)).toBe(true);
  });

  it("is kept as text and read back, skipping what it does not understand", () => {
    const marks = withGroupMarked(withGroupMarked({}, "thumbs", [at(3, 2), at(3, 7)]), "letters", [at(0, 0), at(0, 9)]);
    const text = writeMarkedGroups(marks);
    expect(text).toBe("letters:0.0 0.9;thumbs:3.2 3.7");
    expect(readMarkedGroups(text)).toEqual(marks);
    expect(readMarkedGroups("wings:1.1;thumbs:x 3.2;")).toEqual({ thumbs: [at(3, 2)] });
    expect(readMarkedGroups(undefined)).toEqual({});
  });

  it("gives each key its hand and finger from where it sits", () => {
    const letters = PLAIN36.filter(({ row }) => row < 3).map(({ row, col }) => at(row, col));
    const home = [0, 1, 2, 3, 6, 7, 8, 9].map((col) => at(1, col));
    const thumbs = PLAIN36.filter(({ row }) => row === 3).map(({ row, col }) => at(row, col));
    const groups = groupsFromMarks({ letters, home_row: home, thumbs }, PLAIN36)!;
    expect(groups.letters).toHaveLength(30);
    expect(groups.letters.slice(0, 10).map(({ col, hand }) => `${col}${hand[0]}`)).toEqual(["0l", "1l", "2l", "3l", "4l", "5r", "6r", "7r", "8r", "9r"]);
    // Five keys a hand are counted from the inner edge: the outer one is the pinky.
    expect(groups.letters.slice(0, 5).map(({ finger }) => finger)).toEqual(["pinky", "ring", "middle", "index", "index"]);
    expect(groups.letters.slice(5, 10).map(({ finger }) => finger)).toEqual(["index", "index", "middle", "ring", "pinky"]);
    expect(groups.home_row.map(({ finger }) => finger)).toEqual(["pinky", "ring", "middle", "index", "index", "middle", "ring", "pinky"]);
    expect(groups.thumbs.every(({ finger }) => finger === "thumb")).toBe(true);
    expect(groups.thumbs.map(({ hand }) => hand)).toEqual(["left", "left", "left", "right", "right", "right"]);
    expect(groups.numbers).toEqual([]);
  });

  it("is nothing when nothing is marked, and leaves out a place the board has no key for", () => {
    expect(groupsFromMarks({}, PLAIN36)).toBeNull();
    expect(groupsFromMarks({ thumbs: [at(9, 9), at(3, 2)] }, PLAIN36)!.thumbs).toEqual([{ row: 3, col: 2, hand: "left", finger: "thumb" }]);
  });
});

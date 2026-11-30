import { describe, expect, it } from "vitest";
import { keyGrid, landing, relativePlaces } from "./key-grid";
import { profileById } from "./boards/profiles";

const groups = profileById("glove80")!.keyGroups!;
const glove80 = keyGrid({ rows: 6, cols: 14 }, groups);

describe("a board's keys as rows and columns", () => {
  it("is the matrix on a board without groups", () => {
    const grid = keyGrid({ rows: 2, cols: 3 }, null);
    expect([grid.rows, grid.width]).toEqual([2, 3]);
    expect(grid.places.get("1,2")).toEqual({ row: 1, col: 2, hand: undefined });
  });

  it("puts the halves side by side and the thumbs in their clusters", () => {
    expect(glove80.width).toBe(12);
    expect(glove80.places.get("3,5")).toMatchObject({ row: 3, col: 5, hand: "left" });
    expect(glove80.places.get("3,8")).toMatchObject({ row: 3, col: 6, hand: "right" });
    expect(glove80.places.get("2,6")).toEqual({ thumb: 2, hand: "left" });
    expect(glove80.places.get("2,7")).toEqual({ thumb: 2, hand: "right" });
  });

  it("keeps a group's shape, across the halves", () => {
    const keys = [{ row: 3, col: 4 }, { row: 2, col: 5 }, { row: 3, col: 5 }];
    const places = relativePlaces(glove80, keys);
    expect(places).toEqual([{ row: 1, col: -1 }, { row: 0, col: 0 }, { row: 1, col: 0 }]);
    // Top-left on the right hand's inner top-letter key: the left one lands on the left hand's inner column.
    expect(landing(glove80, places as never, { row: 2, col: 8 })).toEqual({
      ok: true,
      keys: [{ row: 3, col: 5 }, { row: 2, col: 8 }, { row: 3, col: 8 }],
    });
  });

  it("moves thumbs to the hand the group lands on", () => {
    const places = relativePlaces(glove80, [{ row: 2, col: 5 }, { row: 1, col: 6 }]);
    expect(places).toEqual([{ row: 0, col: 0 }, { thumb: 1, side: "same" }]);
    expect(landing(glove80, places as never, { row: 2, col: 9 })).toEqual({ ok: true, keys: [{ row: 2, col: 9 }, { row: 1, col: 7 }] });
  });

  it("refuses all of it when a key lands off the keyboard, saying which way", () => {
    const places = relativePlaces(glove80, [{ row: 2, col: 0 }, { row: 2, col: 1 }, { row: 3, col: 1 }]);
    expect(landing(glove80, places as never, { row: 2, col: 13 })).toEqual({ ok: false, reason: "off", off: ["right", "right"], total: 3 });
    expect(landing(glove80, places as never, { row: 5, col: 0 })).toEqual({ ok: false, reason: "off", off: ["down"], total: 3 });
    expect(landing(glove80, places as never, { row: 2, col: 6 })).toEqual({ ok: false, reason: "thumb-target" });
  });
});

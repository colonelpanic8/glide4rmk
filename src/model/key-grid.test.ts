import { describe, expect, it } from "vitest";
import { keyGrid, landing, relativePlaces } from "./key-grid";
import { profileById } from "./boards/profiles";
import { thumbTransferMap } from "./boards/transfer";

const glove80 = keyGrid({ rows: 6, cols: 14 }, profileById("glove80")!.keyGroups!);
const go60 = keyGrid({ rows: 5, cols: 14 }, profileById("go60")!.keyGroups!);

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

  it("names semantic rows from key groups and leaves them null for a plain matrix", () => {
    expect(glove80.rowNames).toEqual(["function", "numbers", "top", "home", "bottom-letters", "bottom"]);
    expect(go60.rowNames).toEqual(["numbers", "top", "home", "bottom-letters", "bottom"]);
    expect(keyGrid({ rows: 2, cols: 3 }, null).rowNames).toBeNull();
  });

  it("lands across boards with a thumb map and flags groups taller than the target board", () => {
    const toGo60 = thumbTransferMap("glove80", "go60")!;
    const toGlove80 = thumbTransferMap("go60", "glove80")!;

    // Glove80 home key + lower thumb -> Go60 home key + Go60 thumb (and mirrored to right hand).
    const withLowerThumb = relativePlaces(glove80, [{ row: 3, col: 4 }, { row: 3, col: 6 }]);
    expect(landing(go60, withLowerThumb as never, { row: 2, col: 4 }, { thumb: (t) => toGo60.get(t) })).toEqual({
      ok: true,
      keys: [{ row: 2, col: 4 }, { row: 0, col: 6 }],
    });
    expect(landing(go60, withLowerThumb as never, { row: 2, col: 9 }, { thumb: (t) => toGo60.get(t) })).toEqual({
      ok: true,
      keys: [{ row: 2, col: 9 }, { row: 0, col: 7 }],
    });

    // Glove80 upper thumb has no counterpart on Go60.
    const withUpperThumb = relativePlaces(glove80, [{ row: 3, col: 4 }, { row: 0, col: 6 }]);
    expect(landing(go60, withUpperThumb as never, { row: 2, col: 4 }, { thumb: (t) => toGo60.get(t) })).toEqual({
      ok: false,
      reason: "off",
      off: ["thumb"],
      total: 2,
    });

    // Go60 main key + thumbs -> Glove80 main key + Glove80 lower thumbs.
    const fromGo60 = relativePlaces(go60, [{ row: 2, col: 4 }, { row: 0, col: 6 }, { row: 2, col: 7 }]);
    expect(landing(glove80, fromGo60 as never, { row: 3, col: 4 }, { thumb: (t) => toGlove80.get(t) })).toEqual({
      ok: true,
      keys: [{ row: 3, col: 4 }, { row: 3, col: 6 }, { row: 5, col: 7 }],
    });

    // 6-row tall Glove80 column exceeds Go60's 5 rows.
    const tall = relativePlaces(glove80, [0, 1, 2, 3, 4, 5].map((row) => ({ row, col: 2 })));
    expect(landing(go60, tall as never, { row: 0, col: 2 }, { thumb: (t) => toGo60.get(t) })).toEqual({
      ok: false,
      reason: "off",
      off: ["tall"],
      total: 6,
    });
  });
});

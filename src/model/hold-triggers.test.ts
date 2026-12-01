import { describe, expect, it } from "vitest";
import type { KeyAction } from "./action-types";
import { GLOVE80_KEY_GROUPS } from "./boards/key-groups";
import { holdTriggerProblem, holdTriggersOf, otherHandOf, sameKeys, toggledKey, typingKeys, withHoldTriggers } from "./hold-triggers";

const table = [
  { profile: 0, row: 1, col: 1 },
  { profile: 3, row: 2, col: 2 },
  { profile: 3, row: 2, col: 3 },
];

describe("a profile's hold-trigger keys", () => {
  it("are read for one profile only", () => {
    expect(holdTriggersOf(table, 3)).toEqual([{ row: 2, col: 2 }, { row: 2, col: 3 }]);
    expect(holdTriggersOf(table, 7)).toEqual([]);
  });

  it("are replaced without touching another profile's, each key once", () => {
    expect(withHoldTriggers(table, 3, [{ row: 4, col: 5 }, { row: 4, col: 5 }])).toEqual([
      { profile: 0, row: 1, col: 1 },
      { profile: 3, row: 4, col: 5 },
    ]);
  });

  it("toggle a key in and out, and compare in any order", () => {
    const one = toggledKey([], { row: 1, col: 2 });
    expect(one).toEqual([{ row: 1, col: 2 }]);
    expect(toggledKey(one, { row: 1, col: 2 })).toEqual([]);
    expect(sameKeys([{ row: 1, col: 1 }, { row: 2, col: 2 }], [{ row: 2, col: 2 }, { row: 1, col: 1 }])).toBe(true);
    expect(sameKeys([{ row: 1, col: 1 }], [{ row: 2, col: 2 }])).toBe(false);
  });

  it("must fit the table the profiles share; none always fits", () => {
    expect(holdTriggerProblem(table, 3, [{ row: 0, col: 0 }, { row: 0, col: 1 }], 3)).toBe(null);
    expect(holdTriggerProblem(table, 3, [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }], 3)).toMatch(/^Only 2 more keys fit/);
    expect(holdTriggerProblem(table, 3, [{ row: 0, col: 0 }], null)).toMatch(/cannot limit/);
    expect(holdTriggerProblem(table, 3, [], null)).toBe(null);
  });
});

describe("the other hand", () => {
  const cols = 14;
  const layer = (places: [number, number][]): KeyAction[] => {
    const keys: KeyAction[] = Array(6 * cols).fill("No");
    for (const [row, col] of places) keys[row * cols + col] = { TapHold: [{ Key: "A" }, { Key: "LShift" }, 2] } as unknown as KeyAction;
    return keys;
  };

  it("is the hand opposite every key that uses the profile", () => {
    expect(otherHandOf([layer([[3, 1], [3, 2]])], cols, GLOVE80_KEY_GROUPS, 2)).toBe("right");
    expect(otherHandOf([layer([[3, 12]])], cols, GLOVE80_KEY_GROUPS, 2)).toBe("left");
  });

  it("picks the letters and thumbs of a hand, which fit the table", () => {
    const right = typingKeys(GLOVE80_KEY_GROUPS, "right");
    expect(right).toHaveLength(24);
    expect(right.every(({ col }) => col >= 7)).toBe(true);
  });

  it("is unknown when the profile is used on both hands or not at all", () => {
    expect(otherHandOf([layer([[3, 1], [3, 12]])], cols, GLOVE80_KEY_GROUPS, 2)).toBeNull();
    expect(otherHandOf([layer([])], cols, GLOVE80_KEY_GROUPS, 2)).toBeNull();
    expect(otherHandOf([layer([[3, 1]])], cols, GLOVE80_KEY_GROUPS, 5)).toBeNull();
  });
});

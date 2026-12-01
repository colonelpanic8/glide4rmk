import { describe, expect, it } from "vitest";
import { emptyMorseProfile } from "./slots";
import { TIMING_MILLIS, TIMING_SWITCHES, withSwitch } from "./morse-timing";

describe("a timing's fields", () => {
  it("name every field of a profile once, besides its mode", () => {
    const fields = Object.keys(emptyMorseProfile()).filter((field) => field !== "mode").sort();
    expect([...TIMING_MILLIS, ...TIMING_SWITCHES].sort()).toEqual(fields);
  });

  it("keep unilateral tap and opposite-hand hold from both being on", () => {
    const unilateral = withSwitch(emptyMorseProfile(), "unilateral_tap", true);
    const opposite = withSwitch(unilateral, "opposite_hand_hold", true);
    expect(opposite.opposite_hand_hold).toBe(true);
    expect(opposite.unilateral_tap).toBeUndefined();
    expect(withSwitch(opposite, "unilateral_tap", false)).toMatchObject({ unilateral_tap: false, opposite_hand_hold: true });
    expect(withSwitch(unilateral, "retro_tap", true)).toMatchObject({ unilateral_tap: true, retro_tap: true });
  });
});

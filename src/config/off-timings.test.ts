import { describe, expect, it } from "vitest";
import { withOffTimings } from "./off-timings";

const file = (holdTaps: unknown[]) => JSON.stringify({ keyboard: "glove80", layers: [], holdTaps });
const holdTaps = (text: string) => (JSON.parse(text) as { holdTaps: unknown[] }).holdTaps;

describe("withOffTimings", () => {
  it("reads quick tap -1 as 0 and leaves prior idle -1 out", () => {
    const text = file([{ name: "&ltb", tappingTermMs: 200, quickTapMs: -1, requirePriorIdleMs: -1 }]);
    expect(holdTaps(withOffTimings(text))).toEqual([{ name: "&ltb", tappingTermMs: 200, quickTapMs: 0 }]);
  });

  it("reads any negative value as off, as ZMK does", () => {
    const text = file([{ name: "&a", quickTapMs: -5, requirePriorIdleMs: -100 }]);
    expect(holdTaps(withOffTimings(text))).toEqual([{ name: "&a", quickTapMs: 0 }]);
  });

  it("keeps timings that are on, and hold-taps without -1", () => {
    const text = file([
      { name: "&a", quickTapMs: -1, requirePriorIdleMs: 150 },
      { name: "&b", quickTapMs: 175, requirePriorIdleMs: 0 },
    ]);
    expect(holdTaps(withOffTimings(text))).toEqual([
      { name: "&a", quickTapMs: 0, requirePriorIdleMs: 150 },
      { name: "&b", quickTapMs: 175, requirePriorIdleMs: 0 },
    ]);
  });

  it("returns the same text when nothing is off", () => {
    const text = file([{ name: "&a", quickTapMs: 0, requirePriorIdleMs: 0 }]);
    expect(withOffTimings(text)).toBe(text);
  });

  it("returns TOML, broken text and files without hold-taps as they are", () => {
    for (const text of ["[behavior]\nquick_tap_ms = -1\n", "{ not json", "[]", JSON.stringify({ layers: [] })]) {
      expect(withOffTimings(text)).toBe(text);
    }
  });
});

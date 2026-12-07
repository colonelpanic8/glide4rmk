// Every test that needs a `WorkbenchState` gets it from `testState`
// (src/test/state.ts), so a new state field is one edit there. A literal cast
// to the whole state hides a field it lacks until a screen reads it.

import { describe, expect, it } from "vitest";
import { readSourcesUnder } from "./sources";

/** A cast of a literal to the whole state, or to `Omit<WorkbenchState, …>` built by hand. */
const HAND_BUILT = /as (?:unknown as )?WorkbenchState\b(?!\[)|:\s*Omit<WorkbenchState\b/;

function handBuiltStates(files: Record<string, string>): string[] {
  return Object.entries(files)
    .filter(([path]) => /\.test\.tsx?$/.test(path) && !path.startsWith("src/architecture/"))
    .flatMap(([path, text]) =>
      text.split("\n").flatMap((line, index) => (HAND_BUILT.test(line) ? [`${path}:${index + 1}`] : [])),
    );
}

describe("test states", () => {
  it("finds a state cast by hand, and not a part of one", () => {
    expect(handBuiltStates({ "a.test.ts": "const s = { layers } as unknown as WorkbenchState;" })).toEqual(["a.test.ts:1"]);
    expect(handBuiltStates({ "a.test.ts": "const opened: Omit<WorkbenchState, \"base\"> = {" })).toEqual(["a.test.ts:1"]);
    expect(handBuiltStates({ "a.test.ts": "const l = {} as unknown as WorkbenchState[\"labels\"];" })).toEqual([]);
    expect(handBuiltStates({ "a.ts": "const s = {} as WorkbenchState;" })).toEqual([]);
  });

  it("every test builds its state with testState", () => {
    expect(handBuiltStates(readSourcesUnder("src"))).toEqual([]);
  });
});

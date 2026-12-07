import { describe, expect, it } from "vitest";
import { withTestWorkbench, type TestBoard } from "../test/harness";
import { plain36Board } from "../session/mock/plain36";
import { BEHAVIOR_ORDER, allBehaviorRows, behaviorRowsInputOf, unusedBehaviorRows } from "./behavior-rows";
import { macroOpsOf } from "../model/wanted";

const BOARDS: Array<[string, TestBoard]> = [
  ["TailorKey on a Glove80", { fixture: "tailorkey" }],
  ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ["the plain 36 (no RGB)", plain36Board],
];

describe("the Behavior Library's rows, without a screen", () => {
  it.each(BOARDS)("on %s, has one row per stored behavior, each with its use and what it stores", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ state, bundle }) => {
      const input = behaviorRowsInputOf(state(), bundle.caps.num_cols);
      const rows = allBehaviorRows(BEHAVIOR_ORDER, input);
      for (const one of rows) {
        expect(one.stored.kind).toBe(one.kind);
        expect(["used", "only-by-unused", "unused"]).toContain(one.use);
        if (one.kind === "forks") expect(one.uses).toBeNull();
        else expect(one.uses).toBe(one.places.length);
      }
      expect(rows.filter((one) => one.kind === "macros").map((one) => one.index)).toEqual(
        macroOpsOf(state()).flatMap((ops, index) => (ops.length > 0 ? [index] : [])),
      );
      expect(unusedBehaviorRows(input).every((one) => one.use !== "used")).toBe(true);
    });
  });

  it("names a behavior only by what someone gave it; a screen words the rest", async () => {
    await withTestWorkbench({ fixture: "tailorkey" }, { mode: "draft" }, async ({ state, bundle }) => {
      const rows = allBehaviorRows(BEHAVIOR_ORDER, behaviorRowsInputOf(state(), bundle.caps.num_cols));
      expect(rows.length).toBeGreaterThan(0);
      for (const one of rows) expect(one.ownName === null || one.ownName.length > 0).toBe(true);
    });
  });
});

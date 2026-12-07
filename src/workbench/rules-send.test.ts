import { describe, expect, it } from "vitest";
import { newRule } from "../model/lighting/rules";
import { withTestWorkbench } from "../test/harness";
import { plain36Board } from "../session/mock/plain36";

const rule = (led: number) => newRule(led, { Solid: { color: { r: 0, g: 200, b: 0 } } } as never);

describe("the condition rules reach the keyboard only through the write path (todo 1)", () => {
  it("in Draft, edited rules wait in the draft and Send writes them with everything else", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ io, session }) => {
      const before = await session.lighting.conditionalScenes.read();
      const rules = [...before, rule(5)];
      expect(io.setRules(rules)).toEqual({ ok: true });
      expect(await session.lighting.conditionalScenes.read()).toEqual(before);
      expect(await io.applyBatch()).toMatchObject({ ok: true });
      expect(await session.lighting.conditionalScenes.read()).toHaveLength(rules.length);
    });
  });

  it("set_rules replaces the table as one commit, judged and undone as one step", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ io, state }) => {
      const before = state().want.runtimeConditionalScenes;
      expect(await io.apply("set_rules", { rules: [rule(1), rule(2)] })).toMatchObject({ ok: true });
      expect(state().want.runtimeConditionalScenes).toHaveLength(2);
      await io.travel("undo");
      expect(state().want.runtimeConditionalScenes).toEqual(before);
    });
  });

  it.each([
    ["a Glove80 without lighting", { fixture: "plain" as const, board: { lighting: false, pointing: false } }],
    ["the plain 36", plain36Board],
  ])("on %s, there are no rules to set", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io }) => {
      expect(io.setRules([rule(1)])).toMatchObject({ ok: false });
      expect(await io.apply("set_rules", { rules: [rule(1)] })).toMatchObject({ ok: false });
    });
  });
});

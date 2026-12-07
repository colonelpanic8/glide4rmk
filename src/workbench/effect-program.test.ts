// An effect program as the workbench applies it (run_effect_program): part of
// what you want, written by the one write path and read back, with the
// effect that runs it; in Draft it waits for Send, and Undo takes it back.

import { describe, expect, it } from "vitest";
import { withTestWorkbench } from "../test/harness";
import { glove80Board } from "../session/mock/glove80";
import { compileStudioProgram } from "../model/lighting/program-compile";
import { defaultParams, parseStudioEffect, STARTER_EFFECT } from "../model/lighting/studio";
import { draftOf } from "./draft/base";
import { effectProgramOf } from "../model/wanted";

const CUSTOM = glove80Board.extensionEffects!.effects.indexOf("Custom");

function program(): number[] {
  const effect = parseStudioEffect(STARTER_EFFECT);
  if ("error" in effect) throw new Error(effect.error);
  const compiled = compileStudioProgram(effect, defaultParams(effect), { loopMs: 0 });
  if ("error" in compiled) throw new Error(compiled.error);
  return [...compiled.bytes];
}

describe("an effect program", () => {
  it("in Live: is loaded and run at once, and the keyboard holds what was read back", async () => {
    await withTestWorkbench(glove80Board, { mode: "live" }, async ({ io, state, session }) => {
      expect(await io.apply("run_effect_program", { program: program(), effect: CUSTOM })).toEqual({ ok: true });
      expect(await session.lighting.readProgram()).toEqual(program());
      expect((await session.lighting.extension()).state.effect).toBe(CUSTOM);
      expect(state().base.program).toEqual(program());
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("in Draft: waits for Send as one change, and Undo takes it back", async () => {
    await withTestWorkbench(glove80Board, { mode: "draft" }, async ({ io, state, session }) => {
      expect(await io.apply("run_effect_program", { program: program(), effect: CUSTOM })).toEqual({ ok: true });
      expect(draftOf(state()).changes.map((change) => change.item.kind).sort()).toEqual(["extension", "program"]);
      expect(await session.lighting.readProgram()).toEqual([]);
      expect(await io.travel("undo")).toEqual({ ok: true });
      expect(draftOf(state()).changes).toEqual([]);
      expect(await io.travel("redo")).toEqual({ ok: true });
      expect((await io.applyBatch()).ok).toBe(true);
      expect(await session.lighting.readProgram()).toEqual(program());
      expect(effectProgramOf(state())).toEqual(program());
    });
  });

  it("is refused on a layout file, which keeps no program", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ io }) => {
      expect(await io.apply("run_effect_program", { program: program(), effect: CUSTOM })).toEqual({
        ok: false,
        message: "This keyboard does not run effect programs.",
      });
    });
  });
});

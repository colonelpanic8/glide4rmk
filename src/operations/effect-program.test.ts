import { describe, expect, it } from "vitest";
import { compileStudioProgram } from "../model/lighting/program-compile";
import { defaultParams, parseStudioEffect, STARTER_EFFECT } from "../model/lighting/studio";
import { layout, row } from "../test/image";
import { noLabels } from "../model/behavior-labels";
import { runOperation, type OperationFacts } from ".";

const facts: OperationFacts = {
  board: null,
  bleProfiles: 0,
  cols: 1,
  sceneCapacity: null,
  ruleCapacity: null,
  activeLayers: [],
  compiledScenes: [],
  compiledRules: [],
  ledNodes: {},
  labels: noLabels(),
  macroSpace: null,
  holdTriggerCapacity: null,
};
const extension = { effect: 2, palette: 0, value: 128, speed: 128 };

function program(): number[] {
  const effect = parseStudioEffect(STARTER_EFFECT);
  if ("error" in effect) throw new Error(effect.error);
  const compiled = compileStudioProgram(effect, defaultParams(effect), { loopMs: 0 });
  if ("error" in compiled) throw new Error(compiled.error);
  return [...compiled.bytes];
}

describe("run_effect_program", () => {
  it("loads the program and makes the effect that runs it the keyboard's effect", () => {
    const before = layout().layer("Base", row("A")).with({ program: [], extension }).build();
    const result = runOperation("run_effect_program", before, { program: program(), effect: 12 }, facts);
    if (!result.ok) throw new Error(result.message);
    expect(result.image.program).toEqual(program());
    expect(result.image.extension).toEqual({ ...extension, effect: 12 });
  });

  it("refuses a keyboard without effect programs, and a program the keyboard would refuse", () => {
    const plain = layout().layer("Base", row("A")).with({ extension }).build();
    expect(runOperation("run_effect_program", plain, { program: program(), effect: 12 }, facts)).toEqual({
      ok: false,
      message: "This keyboard does not run effect programs.",
    });
    const able = layout().layer("Base", row("A")).with({ program: [], extension }).build();
    expect(runOperation("run_effect_program", able, { program: [1, 2, 3], effect: 12 }, facts)).toMatchObject({ ok: false });
  });
});

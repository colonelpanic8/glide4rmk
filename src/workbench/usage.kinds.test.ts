// What counts as a use of a behavior, kind by kind: a key on any layer, an
// encoder, a combo's action, a tap pattern's taps and holds, a fork's outputs,
// a macro's steps, a tap-hold's profile. A combo's or a fork's trigger is
// matched, never performed, so it is no use; nor is the default profile (255)
// or a profile's hold-trigger keys. Each slot's count, places and verdict come
// from one source, so "3×" and "not used" never disagree.

import { describe, expect, it } from "vitest";
import type { ComboDefinition, Fork, KeyAction, MacroOp, Morse, MorseProfileEntry } from "../vendor/rynk-wasm/rynk_wasm";
import { emptyFork, emptyMorse, emptyMorseProfile } from "../model/slots";
import { DEFAULT_TAP_HOLD_PROFILE } from "../model/morse";
import { behaviorUses } from "../operations";
import { layout } from "../test/image";
import { noLabels } from "../model/behavior-labels";
import type { OperationFacts } from "../operations";
import type { KeyboardImage } from "../sync/image";
import { analyzeUsage, usageInputOf, type UsageReport } from "./usage";

const key = (hid: string): KeyAction => ({ Single: { Key: { Hid: hid as never } } });
const macroKey = (slot: number): KeyAction => ({ Single: { TriggerMacro: slot } });
const runs = (slot: number): MacroOp => ({ Tap: { TriggerMacro: slot } });
const plain: MacroOp[] = [{ Tap: { Key: { Hid: "A" as never } } }];
const pattern = (...actions: Morse["actions"]): Morse => ({ ...emptyMorse(), actions });
const profile = (index: number): MorseProfileEntry => ({ index, name: `P${index}`, profile: emptyMorseProfile() });
const fork = (parts: Partial<Fork>): Fork => ({ ...emptyFork(), trigger: key("A"), negative_output: key("A"), positive_output: key("B"), ...parts });

const COLS = 2;
const FACTS: OperationFacts = {
  board: null,
  bleProfiles: 4,
  cols: COLS,
  sceneCapacity: null,
  ruleCapacity: null,
  activeLayers: [],
  compiledScenes: [],
  compiledRules: [],
  ledNodes: {},
  labels: noLabels(),
  macroSpace: { slots: 4, bytes: 256 },
  holdTriggerCapacity: null,
};
const report = (image: KeyboardImage): UsageReport => analyzeUsage(usageInputOf(image, COLS));
const base = (...keys: KeyAction[]) => layout().layer("Base", [...keys, ...Array.from({ length: COLS * 2 - keys.length }, (): KeyAction => "No")]);

/** The report and the delete operation say the same of every filled slot. */
function agree(image: KeyboardImage): void {
  const usage = report(image);
  const uses = behaviorUses(image, COLS);
  for (const slot of usage.macros) if ((image.macroOps?.[slot.index]?.length ?? 0) > 0) expect([`macros:${slot.index}`, uses.get(`macros:${slot.index}`)]).toEqual([`macros:${slot.index}`, slot.use]);
  for (const slot of usage.morse) if (image.morse[slot.index].actions.length > 0) expect([`morse:${slot.index}`, uses.get(`morse:${slot.index}`)]).toEqual([`morse:${slot.index}`, slot.use]);
  for (const slot of usage.profiles) expect([`profiles:${slot.index}`, uses.get(`profiles:${slot.index}`)]).toEqual([`profiles:${slot.index}`, slot.use]);
  for (const slot of [...usage.macros, ...usage.morse, ...usage.profiles]) expect(slot.use === "used").toBe(slot.refs.length > 0);
}

describe("what uses a behavior, kind by kind", () => {
  it("a key on any layer", () => {
    const image = base(key("A")).layer("Nav", [macroKey(0), "No", "No", "No"]).with({ macroOps: [plain] }).build();
    expect(report(image).macros[0]).toMatchObject({ refs: ["Nav · r0c0"], use: "used" });
    agree(image);
  });

  it("an encoder, either way it turns", () => {
    const image = base(key("A")).with({ macroOps: [plain, plain], encoders: [[{ clockwise: macroKey(0), counter_clockwise: macroKey(1) }]] }).build();
    const usage = report(image);
    expect(usage.macros[0]).toMatchObject({ refs: ["Base · encoder 0"], use: "used" });
    expect(usage.macros[1]).toMatchObject({ refs: ["Base · encoder 0"], use: "used" });
    agree(image);
  });

  it("a combo's action, not its trigger", () => {
    const combo = { Actions: { actions: [{ Morse: 0 }, key("B")], output: macroKey(0), layers: 0xffffffff } } as ComboDefinition;
    const image = base(key("A"), key("B")).combo(combo).morse(pattern([1, { Key: { Hid: "C" as never } }])).with({ macroOps: [plain] }).build();
    const usage = report(image);
    expect(usage.macros[0]).toMatchObject({ refs: ["Combo 0"], use: "used" });
    expect(usage.morse[0]).toMatchObject({ refs: [], use: "unused" });
    agree(image);
  });

  it("a tap pattern's taps and holds, through the key that uses it", () => {
    const image = base({ Morse: 0 }).morse(pattern([1, { TriggerMacro: 0 }], [2, { TriggerMacro: 1 }])).with({ macroOps: [plain, plain] }).build();
    const usage = report(image);
    expect(usage.morse[0]).toMatchObject({ refs: ["Base · r0c0"], use: "used" });
    expect(usage.macros[0]).toMatchObject({ refs: ["Morse 0 via Base · r0c0"], use: "used" });
    expect(usage.macros[1]).toMatchObject({ refs: ["Morse 0 via Base · r0c0"], use: "used" });
    agree(image);
  });

  it("a fork's outputs, not its trigger", () => {
    const image = base(key("A"))
      .morse(pattern([1, { Key: { Hid: "C" as never } }]))
      .morse(pattern([1, { Key: { Hid: "D" as never } }]))
      .fork(fork({ trigger: { Morse: 0 }, negative_output: { Morse: 1 }, positive_output: macroKey(0) }))
      .with({ macroOps: [plain] })
      .build();
    const usage = report(image);
    expect(usage.morse[0]).toMatchObject({ refs: [], use: "unused" });
    expect(usage.morse[1]).toMatchObject({ refs: ["Fork 0"], use: "used" });
    expect(usage.macros[0]).toMatchObject({ refs: ["Fork 0"], use: "used" });
    expect(usage.forks[0].use).toBe("used");
    agree(image);
  });

  it("a fork applies everywhere, so it is never 'not used'", () => {
    const image = base(key("C")).fork(fork({ trigger: key("Z") })).build();
    expect(report(image).forks[0].use).toBe("used");
    expect(behaviorUses(image, COLS).get("forks:0")).toBe("used");
  });

  it("a macro's steps, however deep", () => {
    const image = base(macroKey(0)).with({ macroOps: [[runs(1)], [runs(2)], plain] }).build();
    const usage = report(image);
    expect(usage.macros[1]).toMatchObject({ refs: ["Macro 0 via Base · r0c0"], use: "used" });
    expect(usage.macros[2]).toMatchObject({ refs: ["Macro 1 via Base · r0c0"], use: "used" });
    expect(usage.macros[0].refersTo).toEqual([{ kind: "macro", index: 1 }]);
    agree(image);
  });

  it("a macro only unused macros run, and two that only run each other", () => {
    const image = base(key("A")).with({ macroOps: [[runs(1)], plain, [runs(3)], [runs(2)]] }).build();
    const usage = report(image);
    expect(usage.macros.map((macro) => macro.use)).toEqual(["unused", "only-by-unused", "only-by-unused", "only-by-unused"]);
    agree(image);
  });

  it("a tap-hold's profile (its third field), with the keys that use it", () => {
    const tapHold: KeyAction = { TapHold: [{ Key: { Hid: "A" as never } }, { Key: { Hid: "LShift" as never } }, 1] };
    const image = base(key("B"), tapHold).with({ morseProfiles: [profile(0), profile(1)] }).build();
    const usage = report(image);
    expect(usage.profiles.find((one) => one.index === 1)).toMatchObject({ refs: ["Base · r0c1"], use: "used" });
    expect(usage.profiles.find((one) => one.index === 1)?.refSites).toEqual([{ label: "Base · r0c1", target: { kind: "cell", layer: 0, row: 0, col: 1 } }]);
    expect(usage.profiles.find((one) => one.index === 0)).toMatchObject({ refs: [], use: "unused" });
    agree(image);
  });

  it("neither the default profile nor a profile's hold-trigger keys are uses", () => {
    const tapHold: KeyAction = { TapHold: [{ Key: { Hid: "A" as never } }, { Key: { Hid: "LShift" as never } }, DEFAULT_TAP_HOLD_PROFILE] };
    const image = base(tapHold)
      .with({ morseProfiles: [profile(0)], holdTriggerPositions: [{ profile: 0, row: 0, col: 0 }, { profile: DEFAULT_TAP_HOLD_PROFILE, row: 0, col: 1 }] })
      .build();
    const usage = report(image);
    expect(usage.profiles.map((one) => [one.index, one.use])).toEqual([[0, "unused"]]);
    expect(usage.warnings.join(" ")).not.toMatch(/255/);
    agree(image);
  });
});

describe("delete the unused", () => {
  it("keeps a macro another used macro runs", async () => {
    const { runOperation } = await import("../operations");
    const image = base(macroKey(0)).with({ macroOps: [[runs(1)], plain, plain] }).build();
    const result = runOperation("delete_unused_behaviors", image, {}, FACTS);
    expect(result.ok && result.image.macroOps?.map((ops) => ops.length)).toEqual([1, 1, 0]);
  });
});

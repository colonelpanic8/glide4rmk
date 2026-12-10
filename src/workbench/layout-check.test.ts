import { describe, expect, it } from "vitest";
import type { ComboDefinition, Fork, Morse } from "../vendor/rynk-wasm/rynk_wasm";
import { encodeMacros, hidStep } from "../model/macros";
import { emptyMorse, emptyMorseProfile, noStateBits } from "../model/slots";
import { withTestWorkbench } from "../test/harness";
import { key, layout, mo, row } from "../test/image";
import { checkLayout, layoutCheckInputOf, macroSendsNothing, morseSendsNothing, savedCheckFindings } from "./layout-check";
import { canCheckSavedLayout, checkSavedLayout } from "./layout-check-saved";

const holdMorse: Morse = {
  profile: emptyMorseProfile(),
  actions: [
    [2, { Key: { Hid: "A" } }],
    [3, { Key: { Hid: "B" } }],
  ],
};

function makeFork(overrides: Partial<Fork>): Fork {
  return {
    trigger: key("A"),
    negative_output: key("A"),
    positive_output: key("B"),
    match_any: noStateBits(),
    match_none: noStateBits(),
    kept_modifiers: noStateBits().modifiers,
    bindable: true,
    layers: 0xffffffff,
    ...overrides,
  };
}

describe("checkLayout", () => {
  it("reports nothing on a clean layout with intentional No and Transparent keys", () => {
    const image = layout()
      .layer("Base", row("A B MO(1) --"))
      .layer("Nav", row("__ Left Down Right"))
      .vacant()
      .build();

    const report = checkLayout({ image, cols: 4 });
    expect(report.findings).toEqual([]);
    expect(report.counts).toEqual({ total: 0, error: 0, warning: 0, info: 0 });
  });

  it("reports nothing on the plain Glove80 fixture and passes checkSavedLayout", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ bundle, state }) => {
      const report = checkLayout(layoutCheckInputOf(state(), bundle));
      expect(report.findings).toEqual([]);
      expect(canCheckSavedLayout(bundle)).toBe(true);
      const saved = await checkSavedLayout(bundle, state(), { name: "plain" });
      expect(saved).not.toBeNull();
      expect(saved!.check).toEqual({ ok: true });
    });
  });

  it("finds unreachable layers with no activator or only unreachable activators", () => {
    const image = layout()
      .layer("Base", row("A B"))
      .layer("Island", row("C MO(2)"))
      .layer("Chain", row("D E"))
      .vacant()
      .build();

    const report = checkLayout({ image, cols: 2 });
    const unreachable = report.findings.filter((f) => f.rule === "unreachable-layer");
    expect(unreachable).toHaveLength(2);
    expect(unreachable[0]).toMatchObject({
      category: "layers",
      severity: "warning",
      target: { kind: "layer", layer: 1 },
      meta: { rule: "unreachable-layer", layer: 1, reason: "no-activator" },
    });
    expect(unreachable[1]).toMatchObject({
      category: "layers",
      severity: "warning",
      target: { kind: "layer", layer: 2 },
      meta: { rule: "unreachable-layer", layer: 2, reason: "unreachable-chain" },
    });
  });

  it("flags broken references as errors (missing layer, macro, morse, out-of-range profile, indirect slot)", () => {
    const brokenMorse: Morse = {
      profile: emptyMorseProfile(),
      actions: [[2, { LayerOn: 9 }]],
    };
    const image = layout()
      .layer("Base", [
        mo(7),
        { Single: { TriggerMacro: 3 } },
        { Morse: 4 },
        { TapHold: [{ Key: { Hid: "A" } }, { Key: { Hid: "B" } }, 6] },
        { Morse: 0 },
      ])
      .morse(brokenMorse)
      .with({ macroOps: [] })
      .build();

    const report = checkLayout({ image, cols: 5, profileCount: 4 });
    const broken = report.findings.filter((f) => f.rule === "broken-reference");
    expect(broken.every((f) => f.severity === "error" && f.category === "broken")).toBe(true);
    expect(broken.map((f) => f.target)).toEqual([
      { kind: "key", layer: 0, row: 0, col: 0 },
      { kind: "key", layer: 0, row: 0, col: 1 },
      { kind: "key", layer: 0, row: 0, col: 2 },
      { kind: "key", layer: 0, row: 0, col: 3 },
      { kind: "behavior", behavior: "morse", slot: 0 },
    ]);
  });

  it("flags transparent keys on the default layer only for physical keys", () => {
    const image = layout()
      .layer("Base", ["Transparent", "Transparent", key("A"), "No"])
      .build();

    const report = checkLayout({
      image,
      cols: 2,
      // (0,1) is a matrix hole, not a physical key
      physicalKeys: [
        { row: 0, col: 0 },
        { row: 1, col: 0 },
        { row: 1, col: 1 },
      ],
    });
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]).toMatchObject({
      rule: "transparent-on-default",
      category: "keys",
      severity: "warning",
      target: { kind: "key", layer: 0, row: 0, col: 0 },
    });
  });

  it("flags keys that send nothing (empty macro, empty morse, empty TapHold/Tap, missing profile, vacant layer)", () => {
    const delayOnlyMacro = encodeMacros([[{ kind: "delay", ms: 20 }].map((step) => step)][0] ? [{ steps: [{ kind: "delay", ms: 20 }] }] : []);
    const allNoMorse: Morse = { profile: emptyMorseProfile(), actions: [[2, "No"]] };
    const image = layout()
      .layer("Base", [
        { Single: { TriggerMacro: 0 } },
        { Morse: 0 },
        { TapHold: ["No", "No", 255] },
        { Tap: "No" },
        { TapHold: [{ Key: { Hid: "A" } }, "No", 1] },
        mo(1),
      ])
      .vacant()
      .morse(allNoMorse)
      .with({ macroOps: delayOnlyMacro, morseProfiles: [] })
      .build();

    const report = checkLayout({ image, cols: 6, profileCount: 4 });
    const rules = report.findings.map((f) => f.rule);
    expect(rules).toContain("key-empty-macro");
    expect(rules).toContain("key-empty-morse");
    expect(rules).toContain("key-empty-taphold");
    expect(rules).toContain("key-missing-profile");
    expect(rules).toContain("key-vacant-layer");
    // Only-one-side TapHold (col 4) is NOT flagged as empty TapHold.
    const emptyTapHolds = report.findings.filter((f) => f.rule === "key-empty-taphold");
    expect(emptyTapHolds.map((f) => f.target)).toEqual([
      { kind: "key", layer: 0, row: 0, col: 2 },
      { kind: "key", layer: 0, row: 0, col: 3 },
    ]);
  });

  it("flags encoder bindings that send nothing and deduplicates identical encoder findings", () => {
    const image = layout()
      .layer("Base", row("A B"))
      .morse(emptyMorse())
      .with({
        encoders: [[{ clockwise: { Morse: 0 }, counter_clockwise: { Morse: 0 } }]],
      })
      .build();

    const report = checkLayout({ image, cols: 2 });
    const encFindings = report.findings.filter((f) => f.target?.kind === "encoder");
    expect(encFindings).toHaveLength(1);
    expect(encFindings[0]).toMatchObject({
      rule: "key-empty-morse",
      target: { kind: "encoder", layer: 0, id: 0 },
    });
  });

  it("flags incomplete, unbound, unreachable, duplicate, and empty-output combos", () => {
    const combos: ComboDefinition[] = [
      // 0: incomplete (1 trigger)
      { Positions: { positions: [{ row: 0, col: 0 }], output: key("X"), layers: 0xffffffff } },
      // 1: incomplete (no output)
      { Positions: { positions: [{ row: 0, col: 0 }, { row: 0, col: 2 }], output: "No", layers: 0xffffffff } },
      // 2: action combo with unbound trigger Z
      { Actions: { actions: [key("A"), key("Z")], output: key("C"), layers: 0xffffffff } },
      // 3: scoped to unreachable layer 1
      { Positions: { positions: [{ row: 0, col: 1 }, { row: 0, col: 2 }], output: key("D"), layers: 1 << 1 } },
      // 4 & 5: duplicate position combos on Base
      { Positions: { positions: [{ row: 0, col: 0 }, { row: 0, col: 1 }], output: key("E"), layers: 1 << 0 } },
      { Positions: { positions: [{ row: 0, col: 0 }, { row: 0, col: 1 }], output: key("F"), layers: 1 << 0 } },
      // 6: combo output invokes empty macro
      { Actions: { actions: [key("A"), key("B")], output: { Single: { TriggerMacro: 0 } }, layers: 0xffffffff } },
    ];
    const image = layout()
      .layer("Base", row("A B C D"))
      .layer("Hidden", row("E F G H"))
      .with({ combos, macroOps: [[]] })
      .build();

    const report = checkLayout({ image, cols: 4 });
    const comboFindings = report.findings.filter((f) => f.category === "combos");
    expect(comboFindings.map((f) => f.rule)).toEqual([
      "combo-incomplete",
      "combo-incomplete",
      "combo-unbound-trigger",
      "combo-unreachable-layer",
      "combo-duplicate",
      "combo-empty-output",
    ]);
    expect(comboFindings.find((f) => f.rule === "combo-duplicate")?.target).toEqual({ kind: "combo", index: 5 });
  });

  it("flags unused behaviors (macros, morse, profiles, only-by-unused) and non-firing or empty forks", () => {
    const macroOps = encodeMacros([
      { steps: [hidStep("tap", "A")] }, // 0: used by Base key
      { steps: [{ kind: "tap", action: { TriggerMacro: 2 } }] }, // 1: unused
      { steps: [hidStep("tap", "B")] }, // 2: only used by unused macro 1
    ]);
    const image = layout()
      .layer("Base", [{ Single: { TriggerMacro: 0 } }, key("A")])
      .morse(holdMorse) // unused morse 0
      .fork(makeFork({ trigger: key("Z"), positive_output: key("Y"), negative_output: key("Z") })) // trigger Z unbound
      .fork(makeFork({ trigger: key("A"), positive_output: "No", negative_output: "No" })) // both outputs empty
      .with({
        macroOps,
        morseProfiles: [{ index: 0, name: "Fast", profile: emptyMorseProfile() }],
      })
      .build();

    const report = checkLayout({ image, cols: 2 });
    const behaviorFindings = report.findings.filter((f) => f.category === "behaviors");
    // Warnings sorted before info within the behaviors category.
    expect(behaviorFindings.map((f) => [f.rule, f.severity, f.target])).toEqual([
      ["fork-unbound-trigger", "warning", { kind: "behavior", behavior: "forks", slot: 0 }],
      ["fork-sends-nothing", "warning", { kind: "behavior", behavior: "forks", slot: 1 }],
      ["unused-behavior", "info", { kind: "behavior", behavior: "macros", slot: 1 }],
      ["unused-behavior", "info", { kind: "behavior", behavior: "macros", slot: 2 }],
      ["unused-behavior", "info", { kind: "behavior", behavior: "morse", slot: 0 }],
      ["unused-behavior", "info", { kind: "behavior", behavior: "profiles", slot: 0 }],
    ]);
    expect(behaviorFindings.find((f) => f.id === "unused-behavior:macros:2")?.meta).toMatchObject({
      use: "only-by-unused",
    });
  });

  it("turns saved-check.ts failures and incomplete reads into file findings", () => {
    const image = layout().layer("Base", row("A B")).build();

    const unopenable = checkLayout({
      image,
      cols: 2,
      savedFormat: "TOML",
      savedCheck: { ok: false, opens: false, reason: "unknown key KC_NOPE" },
    });
    expect(unopenable.findings).toHaveLength(1);
    expect(unopenable.findings[0]).toMatchObject({
      rule: "saved-file-unopenable",
      category: "file",
      severity: "error",
      target: null,
    });

    const differs = checkLayout({
      image,
      cols: 2,
      incompleteReads: ["lighting scenes"],
      savedFormat: "TOML",
      savedCheck: { ok: false, opens: true, differences: ["The layer names read back differently"] },
    });
    expect(differs.findings.map((f) => f.rule)).toEqual(["incomplete-read", "saved-file-differs"]);
    expect(differs.findings[1].details).toEqual(["The layer names read back differently"]);
    expect(savedCheckFindings({ ok: true }, "TOML")).toEqual([]);
  });

  it("helpers detect empty macros and morse slots accurately", () => {
    expect(macroSendsNothing({ steps: [] })).toBe(true);
    expect(macroSendsNothing({ steps: [{ kind: "delay", ms: 50 }, { kind: "letGo" }] })).toBe(true);
    expect(macroSendsNothing({ steps: [{ kind: "tap", action: "No" }] })).toBe(true);
    expect(macroSendsNothing({ steps: [hidStep("tap", "A")] })).toBe(false);
    expect(macroSendsNothing({ steps: [{ kind: "text", text: "hi" }] })).toBe(false);
    expect(morseSendsNothing(emptyMorse())).toBe(true);
    expect(morseSendsNothing({ profile: emptyMorseProfile(), actions: [[2, "No"]] })).toBe(true);
    expect(morseSendsNothing(holdMorse)).toBe(false);
  });
});

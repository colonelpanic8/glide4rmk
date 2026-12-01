import { describe, expect, it, vi } from "vitest";
import type { KeyAction, MacroOp, Morse, MorseProfile } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyboardImage } from "../sync/image";
import { noLabels, withLabel, type BehaviorLabels } from "../model/behavior-labels";
import { serializeKeyAction, serializeKeyClip } from "../model/clip";
import { emptyMorse, emptyMorseProfile, noModifiers } from "../model/slots";
import { key, layout, row } from "../test/image";
import { copyKeys, runOperation, type OperationFacts, type OperationResult } from ".";

// A macro costs a byte per step and one per slot: enough to test the space check without the WASM encoder.
vi.mock("../model/macros", async (original) => ({
  ...(await original<typeof import("../model/macros")>()),
  macroTableSize: (macros: MacroOp[][], slots = macros.length) => macros.reduce((n, ops) => n + ops.length, 0) + slots,
}));

const facts = (labels: BehaviorLabels = noLabels(), macroBytes = 64): OperationFacts => ({
  board: null,
  bleProfiles: 0,
  cols: 3,
  sceneCapacity: null,
  ruleCapacity: null,
  activeLayers: [],
  compiledScenes: [],
  compiledRules: [],
  ledNodes: {},
  labels,
  macroSpace: { slots: 3, bytes: macroBytes },
  holdTriggerCapacity: null,
});

const macro = (hid: string): MacroOp[] => [{ Tap: { Key: { Hid: hid } } } as MacroOp];
const runsMacro = (slot: number): Morse => ({ ...emptyMorse(), actions: [[1, { TriggerMacro: slot }]] } as Morse);
const tapHold = (hid: string, profile: number): KeyAction => ({ TapHold: [{ Key: { Hid: hid } }, { Modifier: { ...noModifiers(), left_shift: true } }, profile] }) as KeyAction;
const slow: MorseProfile = { ...emptyMorseProfile(), hold_timeout_ms: 400 } as MorseProfile;

/** Two layers of two rows of three keys; the first key runs tap pattern 0, which runs macro 0. */
function source(): KeyboardImage {
  return layout()
    .layer("Base", [{ Morse: 0 } as KeyAction, ...row("B C D E F")])
    .layer("Nav", row("-- -- -- -- -- --"))
    .morse(runsMacro(0))
    .morse(emptyMorse())
    .with({ macroOps: [macro("H")], morseProfiles: [null, null], holdTriggerPositions: [] })
    .build();
}

const labels = withLabel(withLabel(noLabels(), "morse", 0, { name: "dance", description: "" }), "macros", 0, { name: "hi", description: "" });
const clipOf = (image: KeyboardImage, keys: { row: number; col: number }[], layer = 0, with_ = labels) =>
  serializeKeyClip(copyKeys(image, { board: null, cols: 3, labels: with_ }, layer, keys));
const paste = (image: KeyboardImage, text: string, at: { layer: number; row: number; col: number }, with_ = facts(labels)) =>
  runOperation("paste_keys", image, { ...at, text }, with_);
const ok = (result: OperationResult) => {
  if (!result.ok) throw new Error(result.message);
  return result;
};

describe("pasting keys", () => {
  it("lands the top-left key where pasted and keeps every other's distance", () => {
    const text = clipOf(source(), [{ row: 1, col: 1 }, { row: 0, col: 1 }, { row: 0, col: 2 }]);
    const { image } = ok(paste(source(), text, { layer: 1, row: 0, col: 0 }));
    expect(image.layers[1]).toEqual([key("B"), key("C"), "No", key("E"), "No", "No"]);
    expect(image.layers[0]).toEqual(source().layers[0]);
  });

  it("refuses the whole paste when a key would land off the keyboard", () => {
    const text = clipOf(source(), [{ row: 0, col: 1 }, { row: 0, col: 2 }, { row: 1, col: 1 }]);
    expect(paste(source(), text, { layer: 1, row: 0, col: 2 })).toEqual({
      ok: false,
      message: "1 of the 3 keys would land off the keyboard, so nothing was pasted. Select a key further left for the top-left key.",
    });
    expect(paste(source(), text, { layer: 1, row: 1, col: 0 })).toMatchObject({ ok: false, message: expect.stringContaining("Select a key higher up") });
  });

  it("reuses the behaviors the keys use in the layout they came from", () => {
    const text = clipOf(source(), [{ row: 0, col: 0 }]);
    const { image, labels: after } = ok(paste(source(), text, { layer: 1, row: 1, col: 2 }));
    expect(image.layers[1][5]).toEqual({ Morse: 0 });
    expect(image.morse).toEqual(source().morse);
    expect(image.macroOps).toEqual(source().macroOps);
    expect(after).toEqual(labels);
  });

  it("copies them into free slots in another layout, and points the keys and each other at the copies", () => {
    const text = clipOf(source(), [{ row: 0, col: 0 }, { row: 0, col: 1 }]);
    // Here tap pattern 0 and macro 0 are something else, and a macro is called "hi" already.
    const other = layout()
      .layer("Base", row("-- -- -- -- -- --"))
      .morse({ ...emptyMorse(), actions: [[1, { Key: { Hid: "Z" } }]] } as Morse)
      .morse(emptyMorse())
      .with({ macroOps: [macro("Z")] })
      .build();
    const otherLabels = withLabel(noLabels(), "macros", 0, { name: "hi", description: "" });
    const { image, labels: after } = ok(paste(other, text, { layer: 0, row: 1, col: 1 }, facts(otherLabels)));
    expect(image.layers[0].slice(4)).toEqual([{ Morse: 1 }, key("B")]);
    expect(image.morse[1]).toEqual(runsMacro(1));
    expect(image.macroOps?.[1]).toEqual(macro("H"));
    expect(after?.morse[1].name).toBe("dance");
    expect(after?.macros[1].name).toBe("hi 2");
  });

  it("reuses an identical behavior in another layout, wherever it sits", () => {
    const text = clipOf(source(), [{ row: 0, col: 0 }]);
    const other = layout()
      .layer("Base", row("-- -- -- -- -- --"))
      .morse(emptyMorse())
      .morse(runsMacro(1))
      .with({ macroOps: [macro("Z"), macro("H")] })
      .build();
    const { image } = ok(paste(other, text, { layer: 0, row: 0, col: 0 }));
    expect(image.layers[0][0]).toEqual({ Morse: 1 });
    expect(image.morse).toEqual(other.morse);
    expect(image.macroOps).toEqual(other.macroOps);
  });

  it("refuses the whole paste when there is no room for a behavior, saying which", () => {
    const text = clipOf(source(), [{ row: 0, col: 0 }]);
    const full = layout()
      .layer("Base", row("-- -- -- -- -- --"))
      .morse({ ...emptyMorse(), actions: [[1, { Key: { Hid: "Z" } }]] } as Morse)
      .with({ macroOps: [macro("Z")] })
      .build();
    expect(paste(full, text, { layer: 0, row: 0, col: 0 })).toEqual({ ok: false, message: "Nothing was pasted: no free tap pattern slot for dance." });
    const tight = { ...full, morse: [...full.morse, emptyMorse()] };
    expect(paste(tight, text, { layer: 0, row: 0, col: 0 }, facts(labels, 4))).toEqual({ ok: false, message: "Nothing was pasted: not enough macro space left." });
  });

  it("brings a copied timing profile with its hold-trigger positions", () => {
    const from = { ...source(), morseProfiles: [{ index: 0, name: "hrm", profile: slow }, null], holdTriggerPositions: [{ profile: 0, row: 1, col: 0 }] };
    from.layers[0][1] = tapHold("A", 0);
    const text = clipOf(from, [{ row: 0, col: 1 }]);
    const other = { ...source(), morseProfiles: [{ index: 0, name: "hrm", profile: emptyMorseProfile() }, null] };
    const { image } = ok(paste(other, text, { layer: 1, row: 0, col: 0 }));
    expect(image.layers[1][0]).toEqual(tapHold("A", 1));
    expect(image.morseProfiles?.[1]).toEqual({ index: 1, name: "hrm 2", profile: slow });
    expect(image.holdTriggerPositions).toEqual([{ profile: 1, row: 1, col: 0 }]);
    // Into its own layout the profile is the same one, positions and all.
    expect(ok(paste(from, text, { layer: 1, row: 0, col: 0 })).image.morseProfiles).toEqual(from.morseProfiles);
  });

  it("pastes a version 1 clip as one key", () => {
    const { image } = ok(paste(source(), serializeKeyAction(key("Q")), { layer: 1, row: 1, col: 2 }));
    expect(image.layers[1][5]).toEqual(key("Q"));
  });

  it("refuses keys copied on another keyboard, but not one key", () => {
    const glove = serializeKeyClip({ ...copyKeys(source(), { board: null, cols: 3, labels }, 0, [{ row: 0, col: 1 }, { row: 0, col: 2 }]), board: "glove80" });
    expect(paste(source(), glove, { layer: 1, row: 0, col: 0 })).toMatchObject({ ok: false, message: expect.stringContaining("another keyboard") });
    const one = serializeKeyClip({ ...copyKeys(source(), { board: null, cols: 3, labels }, 0, [{ row: 0, col: 1 }]), board: "glove80" });
    expect(ok(paste(source(), one, { layer: 1, row: 0, col: 0 })).image.layers[1][0]).toEqual(key("B"));
  });
});

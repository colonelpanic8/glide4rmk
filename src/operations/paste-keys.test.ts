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

describe("pasting keys between Glove80 and Go60", () => {
  const COLS = 14;
  const blank = (rows: number) => Array.from({ length: rows * COLS }, () => "No" as KeyAction);
  const boardFacts = (board: "glove80" | "go60", withLabels: BehaviorLabels = noLabels()): OperationFacts => ({
    ...facts(withLabels),
    board,
    cols: COLS,
  });
  const setAt = (layer: KeyAction[], rowIndex: number, colIndex: number, action: KeyAction) => {
    layer[rowIndex * COLS + colIndex] = action;
  };
  const at = (image: KeyboardImage, rowIndex: number, colIndex: number) => image.layers[0][rowIndex * COLS + colIndex];

  function glove80Image(): KeyboardImage {
    const layer = blank(6);
    setAt(layer, 0, 0, key("F1"));
    setAt(layer, 0, 6, key("Escape"));
    setAt(layer, 1, 2, key("Kc2"));
    setAt(layer, 2, 1, key("Q"));
    setAt(layer, 2, 2, key("W"));
    setAt(layer, 3, 1, tapHold("A", 0));
    setAt(layer, 3, 2, { Morse: 0 } as KeyAction);
    setAt(layer, 3, 4, key("F"));
    setAt(layer, 3, 5, key("G"));
    setAt(layer, 3, 8, key("H"));
    setAt(layer, 3, 6, key("Backspace"));
    setAt(layer, 4, 6, key("Delete"));
    setAt(layer, 5, 6, key("Space"));
    setAt(layer, 3, 7, key("Enter"));
    setAt(layer, 5, 0, key("Grave"));
    setAt(layer, 5, 1, key("Home"));
    setAt(layer, 5, 2, key("End"));
    setAt(layer, 5, 3, key("Left"));
    setAt(layer, 5, 4, key("Right"));
    return layout()
      .layer("Base", layer)
      .morse(runsMacro(0))
      .morse(emptyMorse())
      .with({
        macroOps: [macro("H")],
        morseProfiles: [{ index: 0, name: "hrm", profile: slow }, null],
        holdTriggerPositions: [
          { profile: 0, row: 0, col: 9 }, // F6: Glove80-only, omitted on Go60
          { profile: 0, row: 2, col: 9 }, // U -> Go60 (1, 9)
          { profile: 0, row: 3, col: 7 }, // right lower thumb -> Go60 (0, 7)
        ],
      })
      .build();
  }

  function go60Image(): KeyboardImage {
    const layer = blank(5);
    setAt(layer, 2, 4, tapHold("F", 0));
    setAt(layer, 0, 6, key("Tab"));
    setAt(layer, 1, 6, key("Backspace"));
    setAt(layer, 2, 7, key("Space"));
    return layout()
      .layer("Base", layer)
      .morse(emptyMorse())
      .morse(emptyMorse())
      .with({
        macroOps: [],
        morseProfiles: [{ index: 0, name: "go_hrm", profile: slow }, null],
        holdTriggerPositions: [
          { profile: 0, row: 1, col: 9 }, // -> Glove80 (2, 9)
          { profile: 0, row: 0, col: 7 }, // -> Glove80 (3, 7)
        ],
      })
      .build();
  }

  it("pastes a Glove80 shape with lower thumbs, behaviors and hold-trigger positions onto Go60", () => {
    const g80 = glove80Image();
    const g80Labels = withLabel(withLabel(noLabels(), "morse", 0, { name: "dance", description: "" }), "macros", 0, { name: "hi", description: "" });
    const text = serializeKeyClip(
      copyKeys(g80, { board: "glove80", cols: COLS, labels: g80Labels }, 0, [
        { row: 2, col: 1 },
        { row: 2, col: 2 },
        { row: 3, col: 1 },
        { row: 3, col: 2 },
        { row: 3, col: 6 },
        { row: 3, col: 7 },
      ]),
    );
    const go = layout()
      .layer("Base", blank(5))
      .morse(emptyMorse())
      .with({ macroOps: [], morseProfiles: [null, null], holdTriggerPositions: [] })
      .build();

    const { image, labels: after } = ok(paste(go, text, { layer: 0, row: 1, col: 1 }, boardFacts("go60")));
    expect(at(image, 1, 1)).toEqual(key("Q"));
    expect(at(image, 1, 2)).toEqual(key("W"));
    expect(at(image, 2, 1)).toEqual(tapHold("A", 0));
    expect(at(image, 2, 2)).toEqual({ Morse: 0 });
    expect(at(image, 0, 6)).toEqual(key("Backspace"));
    expect(at(image, 0, 7)).toEqual(key("Enter"));
    expect(image.morse[0]).toEqual(runsMacro(0));
    expect(image.macroOps?.[0]).toEqual(macro("H"));
    expect(image.morseProfiles?.[0]).toEqual({ index: 0, name: "hrm", profile: slow });
    expect(image.holdTriggerPositions).toEqual([
      { profile: 0, row: 1, col: 9 },
      { profile: 0, row: 0, col: 7 },
    ]);
    expect(after?.morse[0].name).toBe("dance");
    expect(after?.macros[0].name).toBe("hi");
  });

  it("pastes a Glove80 cross-split pair and lower thumb cluster onto Go60, and pastes a single F-row key anywhere", () => {
    const g80 = glove80Image();
    const go = layout().layer("Base", blank(5)).build();

    const split = serializeKeyClip(copyKeys(g80, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [{ row: 3, col: 5 }, { row: 3, col: 8 }]));
    const splitResult = ok(paste(go, split, { layer: 0, row: 2, col: 5 }, boardFacts("go60")));
    expect([at(splitResult.image, 2, 5), at(splitResult.image, 2, 8)]).toEqual([key("G"), key("H")]);

    const thumbs = serializeKeyClip(copyKeys(g80, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [{ row: 3, col: 6 }, { row: 4, col: 6 }, { row: 5, col: 6 }]));
    const thumbsRight = ok(paste(go, thumbs, { layer: 0, row: 0, col: 7 }, boardFacts("go60")));
    expect([at(thumbsRight.image, 0, 7), at(thumbsRight.image, 1, 7), at(thumbsRight.image, 2, 7)]).toEqual([key("Backspace"), key("Delete"), key("Space")]);

    const oneF = serializeKeyClip(copyKeys(g80, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [{ row: 0, col: 0 }]));
    expect(at(ok(paste(go, oneF, { layer: 0, row: 0, col: 0 }, boardFacts("go60"))).image, 0, 0)).toEqual(key("F1"));
  });

  it("refuses Glove80 keys whole on Go60 when too tall, using an upper thumb, hitting a bottom-row gap, or targeting a thumb", () => {
    const g80 = glove80Image();
    const go = layout().layer("Base", blank(5)).build();

    // 6 rows tall exceeds Go60's 5 rows.
    const tall = serializeKeyClip(copyKeys(g80, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [0, 1, 2, 3, 4, 5].map((r) => ({ row: r, col: 2 }))));
    expect(paste(go, tall, { layer: 0, row: 0, col: 2 }, boardFacts("go60"))).toEqual({
      ok: false,
      message: "1 of the 6 keys would land off the keyboard, so nothing was pasted. This keyboard does not have enough rows for them.",
    });

    // Upper thumb has no Go60 counterpart.
    const upperThumb = serializeKeyClip(copyKeys(g80, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [{ row: 3, col: 4 }, { row: 0, col: 6 }]));
    expect(paste(go, upperThumb, { layer: 0, row: 2, col: 4 }, boardFacts("go60"))).toEqual({
      ok: false,
      message: "1 of the 2 keys would land off the keyboard, so nothing was pasted. This keyboard has no thumb key there for them.",
    });

    // 5 bottom-row keys hit Go60's bottom-row gaps.
    const bottomFive = serializeKeyClip(copyKeys(g80, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [0, 1, 2, 3, 4].map((c) => ({ row: 5, col: c }))));
    expect(paste(go, bottomFive, { layer: 0, row: 4, col: 2 }, boardFacts("go60"))).toEqual({
      ok: false,
      message: "2 of the 5 keys would land off the keyboard, so nothing was pasted. There are no keys there for them: select another key.",
    });

    // Main keys cannot land on a thumb key.
    const pair = serializeKeyClip(copyKeys(g80, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [{ row: 2, col: 1 }, { row: 2, col: 2 }]));
    expect(paste(go, pair, { layer: 0, row: 0, col: 6 }, boardFacts("go60"))).toEqual({
      ok: false,
      message: "The top-left copied key is on a main row: select a key on a main row for it, not a thumb key.",
    });
  });

  it("pastes Go60 keys, thumbs and hold-trigger positions onto Glove80", () => {
    const go = go60Image();
    const text = serializeKeyClip(
      copyKeys(go, { board: "go60", cols: COLS, labels: noLabels() }, 0, [
        { row: 2, col: 4 },
        { row: 0, col: 6 },
        { row: 1, col: 6 },
        { row: 2, col: 7 },
      ]),
    );
    const g80 = layout()
      .layer("Base", blank(6))
      .with({ morseProfiles: [null, null], holdTriggerPositions: [] })
      .build();

    const { image } = ok(paste(g80, text, { layer: 0, row: 3, col: 4 }, boardFacts("glove80")));
    expect(at(image, 3, 4)).toEqual(tapHold("F", 0));
    expect(at(image, 3, 6)).toEqual(key("Tab"));
    expect(at(image, 4, 6)).toEqual(key("Backspace"));
    expect(at(image, 5, 7)).toEqual(key("Space"));
    expect(image.holdTriggerPositions).toEqual([
      { profile: 0, row: 2, col: 9 },
      { profile: 0, row: 3, col: 7 },
    ]);
  });
});

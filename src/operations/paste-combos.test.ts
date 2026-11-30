import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyboardImage } from "../sync/image";
import { noLabels } from "../model/behavior-labels";
import { serializeComboClip } from "../model/clip-groups";
import { emptyCombo } from "../model/slots";
import { key, layout, mo, row } from "../test/image";
import { copyCombos, runOperation, type OperationFacts } from ".";

const facts = (board: string | null = "glove80"): OperationFacts => ({
  board,
  bleProfiles: 0,
  cols: 3,
  sceneCapacity: null,
  ruleCapacity: null,
  activeLayers: [],
  compiledScenes: [],
  compiledRules: [],
  ledNodes: {},
  labels: noLabels(),
  macroSpace: null,
});

const combo = (layers: number, output: KeyAction = key("Z"), cols = [0, 1]): ComboDefinition => ({
  Positions: { positions: cols.map((col) => ({ row: 0, col })), output, layers },
});

/** Base, Sym, Nav; C0 on Sym turns on Nav; C1 on every layer; two free slots. */
function source(): KeyboardImage {
  return layout()
    .layer("Base", row("A B C"))
    .layer("Sym", row("D E F"))
    .layer("Nav", row("G H I"))
    .combo(combo(1 << 1, mo(2)))
    .combo(combo(0xffffffff, key("Y"), [1, 2]))
    .combo(emptyCombo())
    .combo(emptyCombo())
    .build();
}

const copied = (slots: number[], image = source()) => serializeComboClip(copyCombos(image, { board: "glove80", labels: noLabels() }, slots.map((slot) => [slot])));
const paste = (text: string, image = source(), at = facts()) => runOperation("paste_combos", image, { text }, at);

describe("pasting combos", () => {
  it("into the keyboard it came from makes a copy with the same keys, in a free slot", () => {
    const result = paste(copied([0]));
    expect(result.ok && result.image.combos[2]).toEqual(combo(1 << 1, mo(2)));
    expect(result.ok && result.notes?.[0]).toBe("Pasted 1 combo (C2).");
  });

  it("refuses several at once into the keyboard they came from", () => {
    expect(paste(copied([0, 1]))).toEqual({
      ok: false,
      message: "Paste combos one at a time into the keyboard they came from: each copy needs its own keys.",
    });
  });

  it("puts them on their layers by name elsewhere, and skips one whose keys do something else there", () => {
    const other = layout()
      .layer("Main", row("A B C"))
      .layer("Nav", row("-- -- --"))
      .layer("Sym", row("-- -- --"))
      .combo(combo(1 << 2, key("X")))
      .combo(emptyCombo())
      .combo(emptyCombo())
      .build();
    const result = paste(copied([0, 1]), other);
    // C0 clashes on Sym (here layer 2): skipped. C1 on every layer has other keys: pasted.
    expect(result.ok && result.image.combos[1]).toEqual(combo(0xffffffff, key("Y"), [1, 2]));
    expect(result.ok && result.image.combos[2]).toEqual(emptyCombo());
    expect(result.ok && result.notes).toEqual(["Pasted 1 combo (C1).", "Combo C0 was skipped: its keys already do something on its layers."]);
  });

  it("follows the layer it turns on by name", () => {
    const other = layout().layer("Main", row("A B C")).layer("Nav", row("-- -- --")).layer("Sym", row("-- -- --")).combo(emptyCombo()).build();
    const result = paste(copied([0]), other);
    expect(result.ok && result.image.combos[0]).toEqual(combo(1 << 2, mo(1)));
  });

  it("refuses another board's combos, and with no free slot", () => {
    expect(paste(copied([0]), source(), facts("go60"))).toMatchObject({ ok: false, message: expect.stringMatching(/^This combo was copied on a Glove80/) });
    const full = { ...source(), combos: source().combos.slice(0, 2) };
    expect(paste(copied([0]), full)).toEqual({ ok: false, message: "Nothing was pasted: there is no free combo slot for C0." });
  });
});

describe("copying combos", () => {
  it("copies a combo stored once per layer as one combo on all its layers", () => {
    const image = { ...source(), combos: [combo(1 << 0), combo(1 << 2), emptyCombo()] };
    expect(copyCombos(image, { board: "glove80", labels: noLabels() }, [[0, 1]]).combos).toEqual([{ combo: combo(0b101), label: "C0" }]);
  });
});

import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyboardImage } from "../sync/image";
import { noLabels, withLabel } from "../model/behavior-labels";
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
  holdTriggerCapacity: null,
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

describe("a combo's name (ADR 0048)", () => {
  const named = (slot: number, name: string) => withLabel(noLabels(), "combos", slot, { name, description: "" });

  it("is set by rename_combo, unique among combos, and empty is none", () => {
    const renamed = runOperation("rename_combo", source(), { slot: 0, name: " Nav on Sym " }, facts());
    expect(renamed.ok && renamed.labels?.combos).toEqual({ 0: { name: "Nav on Sym", description: "" } });
    const taken = runOperation("rename_combo", source(), { slot: 1, name: "nav on sym" }, { ...facts(), labels: named(0, "Nav on Sym") });
    expect(taken).toEqual({ ok: false, message: "Another combo is called nav on sym" });
    const cleared = runOperation("rename_combo", source(), { slot: 0, name: "" }, { ...facts(), labels: named(0, "Nav on Sym") });
    expect(cleared.ok && cleared.labels?.combos).toEqual({});
    expect(runOperation("rename_combo", source(), { slot: 2, name: "X" }, facts())).toEqual({ ok: false, message: "There is no combo C2" });
  });

  it("goes with its slot: deleting the combo forgets it, and an Undo gives it back", () => {
    const at = { ...facts(), labels: named(0, "Nav") };
    const deleted = runOperation("set_combos", source(), { combos: [{ slot: 0, combo: emptyCombo() }] }, at);
    expect(deleted.ok && deleted.labels?.combos).toEqual({});
    const back = runOperation("set_combos", source(), { combos: [{ slot: 0, combo: combo(1 << 1, mo(2)), name: "Nav" }] }, facts());
    expect(back.ok && back.labels?.combos).toEqual({ 0: { name: "Nav", description: "" } });
  });

  it("travels on the clipboard as the combo's label, and a pasted copy takes a free name", () => {
    const labels = named(0, "Nav");
    const clip = copyCombos(source(), { board: "glove80", labels }, [[0], [1]]);
    expect(clip.combos.map((one) => one.label)).toEqual(["Nav", "C1"]);
    const result = paste(serializeComboClip({ ...clip, combos: [clip.combos[0]] }), source(), { ...facts(), labels });
    expect(result.ok && result.labels?.combos[2]).toEqual({ name: "Nav 2", description: "" });
    expect(result.ok && result.notes?.[0]).toBe("Pasted 1 combo (Nav 2).");
  });
});

import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction, Morse } from "../vendor/rynk-wasm/rynk_wasm";
import { cellRef, judgeChange, layerRef, slotRef } from "./index";
import type { GraphSource, GuardInput } from "./index";

const key = (code: string): KeyAction => ({ Single: { Key: { Hid: code as never } } });
const mo = (layer: number): KeyAction => ({ Single: { LayerOn: layer } });
const holdToLayer = (layer: number): Morse => ({
  profile: {} as Morse["profile"],
  actions: [
    [1, { Key: { Hid: "Escape" } }],
    [2, { LayerOn: layer }],
  ],
});

function side(layers: KeyAction[][], extra: Partial<GraphSource> = {}): GuardInput {
  return {
    defaultLayer: 0,
    source: { layers, cols: 2, combos: [], morse: [], forks: [], macroCount: 0, profileSlots: [], ...extra },
  };
}

describe("Guard", () => {
  it("asks when the last key to a layer with keys on it is overwritten", () => {
    const before = side([[key("A"), mo(1)], [key("B"), "Transparent"]]);
    const after = side([[key("A"), key("C")], [key("B"), "Transparent"]]);
    expect(judgeChange(before, after)).toEqual([
      { rule: "unreachable-layer", tier: "ask", subject: layerRef(1), places: [cellRef(0, 1)] },
    ]);
  });

  it("says nothing when another way to the layer is left, or the layer is empty", () => {
    const twoWays = side([[mo(1), mo(1)], [key("B"), "No"]]);
    expect(judgeChange(twoWays, side([[mo(1), key("C")], [key("B"), "No"]]))).toEqual([]);
    const empty = side([[key("A"), mo(1)], ["Transparent", "No"]]);
    expect(judgeChange(empty, side([[key("A"), key("C")], ["Transparent", "No"]]))).toEqual([]);
  });

  it("judges a swap as one change", () => {
    const before = side([[mo(1), key("A")], [key("B"), "No"]]);
    expect(judgeChange(before, side([[key("A"), mo(1)], [key("B"), "No"]]))).toEqual([]);
  });

  it("names a layer cut off through another, without places of its own", () => {
    const before = side([[key("A"), mo(1)], [key("B"), mo(2)], [key("C"), "No"]]);
    const after = side([[key("A"), key("D")], [key("B"), mo(2)], [key("C"), "No"]]);
    expect(judgeChange(before, after).map((f) => [f.subject, f.places])).toEqual([
      [layerRef(1), [cellRef(0, 1)]],
      [layerRef(2), []],
    ]);
  });

  it("follows a morse slot that turns a layer on", () => {
    const morse = [holdToLayer(1)];
    const before = side([[key("A"), { Morse: 0 }], [key("B"), "No"]], { morse });
    const after = side([[key("A"), key("C")], [key("B"), "No"]], { morse });
    expect(judgeChange(before, after)[0]).toMatchObject({ subject: layerRef(1), places: [cellRef(0, 1)] });
  });

  it("counts a combo's output as a way to a layer, and its trigger keys as none (ADR 0061)", () => {
    const combo = (actions: KeyAction[], output: KeyAction) => ({ Actions: { actions, output, layers: 0xffffffff } }) as ComboDefinition;
    const layers: KeyAction[][] = [[key("A"), mo(1)], [key("B"), "No"]];
    const cut: KeyAction[][] = [[key("A"), key("C")], [key("B"), "No"]];
    // A combo whose output turns layer 1 on keeps it reachable: no question.
    const output = { combos: [combo([key("A"), key("C")], mo(1))] };
    expect(judgeChange(side(layers, output), side(cut, output))).toEqual([]);
    // A combo that only has the layer key among its triggers does not.
    const trigger = { combos: [combo([key("A"), mo(1)], key("X"))] };
    expect(judgeChange(side(layers, trigger), side(cut, trigger))).toEqual([
      { rule: "unreachable-layer", tier: "ask", subject: layerRef(1), places: [cellRef(0, 1)] },
    ]);
    // Taking a combo's output away asks, naming the combo.
    expect(judgeChange(side(cut, output), side(cut, { combos: [combo([key("A"), key("C")], key("X"))] }))).toEqual([
      { rule: "unreachable-layer", tier: "ask", subject: layerRef(1), places: [slotRef("combo", 0)] },
    ]);
  });

  it("stops a key that points at a layer or slot that does not exist", () => {
    const before = side([[key("A"), key("B")]]);
    const after = side([[mo(4), { Morse: 2 }]]);
    expect(judgeChange(before, after)).toEqual([
      { rule: "broken-reference", tier: "stop", subject: layerRef(4), places: [cellRef(0, 0)] },
      { rule: "broken-reference", tier: "stop", subject: slotRef("morse", 2), places: [cellRef(0, 1)] },
    ]);
  });

  it("does not blame a change for what was broken before it", () => {
    const before = side([[mo(4), key("A")]]);
    expect(judgeChange(before, side([[mo(4), key("B")]]))).toEqual([]);
  });

  it("puts stops before questions", () => {
    const before = side([[key("A"), mo(1)], [key("B"), "No"]]);
    const after = side([[mo(9), key("C")], [key("B"), "No"]]);
    expect(judgeChange(before, after).map((f) => f.tier)).toEqual(["stop", "ask"]);
  });

  it("stops a key naming a profile slot the keyboard does not have, and leaves an empty one alone", () => {
    const tapHold = (profile: number): KeyAction => ({ TapHold: [{ Key: { Hid: "A" } }, "No", profile] }) as KeyAction;
    const slots = { profileSlots: [0], profileCount: 4 };
    const before = side([[key("A"), "No"]], slots);
    expect(judgeChange(before, side([[tapHold(4), "No"]], slots))).toEqual([
      { rule: "broken-reference", tier: "stop", subject: slotRef("profile", 4), places: [cellRef(0, 0)] },
    ]);
    expect(judgeChange(before, side([[tapHold(2), "No"]], slots))).toEqual([]);
    expect(judgeChange(before, side([[tapHold(255), "No"]], slots))).toEqual([]);
    // Where the number of slots is not known, a profile is not judged, as before.
    expect(judgeChange(side([[key("A"), "No"]]), side([[tapHold(40), "No"]]))).toEqual([]);
  });
});

describe("Guard across a layer move", () => {
  const named = (...names: string[]) => names.map((name) => ({ occupied: true, name }));

  it("follows each layer to its new slot, so a move cuts nothing off", () => {
    // Lone has keys but nothing turns it on; Sym is reached from Base. Moving
    // Lone above Sym puts Sym in slot 1 and Lone in slot 2 (Base's key follows).
    const before = { ...side([[mo(2), key("A")], [key("L"), "No"], [key("S"), "No"]]), metadata: named("Base", "Lone", "Sym") };
    const after = { ...side([[mo(1), key("A")], [key("S"), "No"], [key("L"), "No"]]), metadata: named("Base", "Sym", "Lone") };
    expect(judgeChange(before, after)).toEqual([]);
  });

  it("still names a layer a change cuts off, in its new slot", () => {
    const before = { ...side([[mo(2), key("A")], [key("L"), "No"], [key("S"), "No"]]), metadata: named("Base", "Lone", "Sym") };
    const after = { ...side([[key("B"), key("A")], [key("S"), "No"], [key("L"), "No"]]), metadata: named("Base", "Sym", "Lone") };
    expect(judgeChange(before, after).map((finding) => [finding.rule, finding.subject])).toEqual([["unreachable-layer", layerRef(1)]]);
  });
});

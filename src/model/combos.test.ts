import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import {
  EVERY_LAYER,
  actionThrough,
  comboCopies,
  comboGroups,
  comboHasKey,
  comboLayers,
  comboNeeds,
  comboTwins,
  comboAsOne,
  comboWithLayer,
  groupLayers,
  layerMask,
  maskOfLayers,
  newPositionCombo,
  toggleComboKey,
  toggleComboLayer,
} from "./combos";
import { emptyCombo } from "./slots";

const A = { Single: { Key: { Hid: "A" } } } as unknown as KeyAction;
const B = { Single: { Key: { Hid: "B" } } } as unknown as KeyAction;
const ESC = { Single: { Key: { Hid: "Escape" } } } as unknown as KeyAction;
const at = (row: number, col: number) => ({ row, col });
const places = (layer: number | undefined, ...keys: Array<[number, number]>): ComboDefinition => ({
  Positions: { positions: keys.map(([row, col]) => at(row, col)), output: ESC, layers: layerMask(layer) },
});
const actions = (...list: KeyAction[]): ComboDefinition => ({ Actions: { actions: list, output: ESC, layers: EVERY_LAYER } });

describe("combos on the canvas", () => {
  it("starts an empty slot as a combo that matches places", () => {
    const result = toggleComboKey(emptyCombo(), at(1, 2), A, 4);
    expect(result).toEqual({ ok: true, combo: { Positions: { positions: [at(1, 2)], output: "No", layers: EVERY_LAYER } } });
  });

  it("adds a key, and takes it out on a second click", () => {
    const one = places(undefined, [0, 0]);
    const two = toggleComboKey(one, at(0, 1), A, 4);
    expect(two.ok && two.combo).toEqual(places(undefined, [0, 0], [0, 1]));
    expect(toggleComboKey(places(undefined, [0, 0], [0, 1]), at(0, 1), A, 4)).toEqual({ ok: true, combo: one });
  });

  it("stops at the keyboard's key limit, but still takes keys out", () => {
    const full = places(undefined, [0, 0], [0, 1]);
    expect(toggleComboKey(full, at(0, 2), A, 2)).toEqual({ ok: false, reason: "full" });
    expect(toggleComboKey(full, at(0, 1), A, 2).ok).toBe(true);
  });

  it("matches a combo of actions by what the key does", () => {
    const combo = actions(A);
    expect(comboHasKey(combo, at(5, 5), A)).toBe(true);
    expect(toggleComboKey(combo, at(5, 5), B, 4)).toEqual({ ok: true, combo: actions(A, B) });
    expect(toggleComboKey(combo, at(5, 5), A, 4)).toEqual({ ok: true, combo: actions() });
    expect(toggleComboKey(combo, at(5, 5), "No", 4)).toEqual({ ok: false, reason: "no-action" });
  });

  it("says what a combo still needs", () => {
    expect(comboNeeds(places(undefined, [0, 0]))).toBe("keys");
    expect(comboNeeds({ Positions: { positions: [at(0, 0), at(0, 1)], output: "No", layers: EVERY_LAYER } })).toBe("action");
    expect(comboNeeds(places(undefined, [0, 0], [0, 1]))).toBeNull();
    expect(comboNeeds(newPositionCombo())).toBe("keys");
  });

  it("finds combos on the same keys whose layers overlap", () => {
    const combos = [places(undefined, [0, 0], [0, 1]), places(2, [0, 1], [0, 0]), places(3, [0, 0], [0, 1]), places(undefined, [0, 0])];
    expect(comboTwins(combos, 0)).toEqual([1, 2]);
    expect(comboTwins(combos, 1)).toEqual([0]);
    expect(comboTwins(combos, 3)).toEqual([]);
  });
});

describe("what a key does for a combo", () => {
  const J = { Single: { Key: { Hid: "J" } } } as unknown as KeyAction;
  const layers: KeyAction[][] = [[J, "No"], ["Transparent", "Transparent"], ["Transparent", J]];

  it("looks through keys that are the same as the layer below", () => {
    expect(actionThrough(layers, 1, 0)).toEqual(J);
    expect(actionThrough(layers, 2, 0)).toEqual(J);
  });

  it("keeps a key's own action, and is No when no layer gives one", () => {
    expect(actionThrough(layers, 2, 1)).toEqual(J);
    expect(actionThrough(layers, 1, 1)).toBe("No");
    expect(actionThrough([["Transparent"]], 0, 0)).toBe("No");
  });

  it("marks an action combo's keys on a layer that only passes them through", () => {
    const combo: ComboDefinition = { Actions: { actions: [J], output: "No", layers: EVERY_LAYER } } as ComboDefinition;
    expect(comboHasKey(combo, { row: 0, col: 0 }, actionThrough(layers, 1, 0))).toBe(true);
  });
});

describe("comboGroups", () => {
  const combo = (positions: { row: number; col: number }[], output: string, layer: number | undefined) =>
    ({ Positions: { positions, output: { Single: { Key: { Hid: output } } }, layers: layerMask(layer) } }) as ComboDefinition;
  const none = { Actions: { actions: [], output: "No", layers: EVERY_LAYER } } as ComboDefinition;

  it("shows a combo stored once per layer as one combo, its slots in order", () => {
    const combos = [
      combo([at(0, 12), at(1, 12)], "F11", 0),
      combo([at(1, 12), at(0, 12)], "F11", 2),
      combo([at(0, 13), at(1, 13)], "F12", 0),
      none,
      combo([at(0, 13), at(1, 13)], "F12", 2),
    ];
    expect(comboGroups(combos)).toEqual([[0, 1], [2, 4]]);
    expect(comboCopies(combos, 4)).toEqual([2]);
    expect(comboCopies(combos, 3)).toEqual([]);
  });

  it("keeps apart combos with another action, kind, a combo on every layer, and one on a layer already in the group", () => {
    const combos = [
      combo([at(0, 1), at(0, 2)], "A", 0),
      combo([at(0, 1), at(0, 2)], "B", 1),
      combo([at(0, 1), at(0, 2)], "A", undefined),
      combo([at(0, 1), at(0, 2)], "A", 0),
      { Actions: { actions: [], output: { Single: { Key: { Hid: "A" } } }, layers: 1 << 1 } } as ComboDefinition,
    ];
    expect(comboGroups(combos)).toEqual([[0], [1], [2], [3], [4]]);
  });

  it("reads a slot on several layers as one combo with all of them, and groups it with its copies", () => {
    const several = combo([at(0, 1), at(0, 2)], "A", 0);
    const combos = [{ Positions: { ...(several as { Positions: object }).Positions, layers: 0b101 } } as ComboDefinition, combo([at(0, 1), at(0, 2)], "A", 3)];
    expect(comboLayers(combos[0])).toEqual([0, 2]);
    expect(comboGroups(combos)).toEqual([[0, 1]]);
    expect(groupLayers(combos, [0, 1])).toEqual([0, 2, 3]);
  });
});

describe("layer masks", () => {
  it("keeps layer 31 unsigned and reads every layer as no layer", () => {
    const top = comboWithLayer(newPositionCombo(), 31);
    expect("Positions" in top && top.Positions.layers).toBe(2 ** 31);
    expect(comboLayers(top)).toEqual([31]);
    expect(comboLayers(newPositionCombo())).toBeUndefined();
  });
});

describe("a combo on several layers", () => {
  const keys: Array<[number, number]> = [[0, 1], [0, 2]];

  it("makes a mask of the layers named, and every layer when they name each one", () => {
    expect(maskOfLayers([0, 2], 5)).toBe(0b101);
    expect(maskOfLayers([4, 0, 1, 2, 3], 5)).toBe(EVERY_LAYER);
    expect(maskOfLayers([1, 7], 5)).toBe(0b10);
  });

  it("turns a layer on and off, keeping the others", () => {
    const one = toggleComboLayer(places(0, ...keys), 3, 5, 0);
    expect(comboLayers(one)).toEqual([0, 3]);
    expect(comboLayers(toggleComboLayer(one, 0, 5, 0))).toEqual([3]);
  });

  it("goes from every layer to every layer but one, and back", () => {
    const four = toggleComboLayer(places(undefined, ...keys), 4, 5, 0);
    expect(comboLayers(four)).toEqual([0, 1, 2, 3]);
    expect(comboLayers(toggleComboLayer(four, 4, 5, 0))).toBeUndefined();
  });

  it("never ends on no layer", () => {
    expect(comboLayers(toggleComboLayer(places(2, ...keys), 2, 5, 1))).toEqual([1]);
  });

  it("stores a combo kept once per layer as one, freeing its copies", () => {
    const combos = [places(0, ...keys), places(1, ...keys), places(3, ...keys), places(undefined, [1, 1], [1, 2])];
    const writes = comboAsOne(combos, 1, 5, emptyCombo());
    expect(writes.map(({ slot }) => slot)).toEqual([1, 0, 2]);
    expect(comboLayers(writes[0].combo)).toEqual([0, 1, 3]);
    expect(writes.slice(1).map(({ combo }) => combo)).toEqual([emptyCombo(), emptyCombo()]);
  });

  it("stores copies on every layer as a combo on every layer", () => {
    const combos = Array.from({ length: 3 }, (_, layer) => places(layer, ...keys));
    expect(comboLayers(comboAsOne(combos, 0, 3, emptyCombo())[0].combo)).toBeUndefined();
  });
});

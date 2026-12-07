import { describe, expect, it } from "vitest";
import type { ComboDefinition, Fork, KeyAction, Morse } from "../../vendor/rynk-wasm/rynk_wasm";
import { withTestWorkbench, type TestBoard, type TestWorkbench } from "../../test/harness";
import { plain36Board } from "../../session/mock/plain36";
import { draftGroups } from "./changes";
import { draftOf } from "./base";
import { layerMetadataOf } from "../../model/wanted";
import type { WorkbenchIo } from "../io";
import { runOperation, type OperationFacts } from "../../operations";
import { noLabels } from "../../model/behavior-labels";
import { layout, row } from "../../test/image";
import { testState } from "../../test/state";
import type { KeyboardImage } from "../../sync";
import { makeWorkbenchReducer } from "../reducer";
import { discardValues } from "./changes";

const key = (code: string): KeyAction => ({ Single: { Key: { Hid: code } } }) as KeyAction;
const layerOn = (layer: number): KeyAction => ({ Single: { LayerOn: layer } }) as KeyAction;
const combo = (output: KeyAction, actions = [key("Q"), key("W")]): ComboDefinition =>
  ({ Actions: { actions, output, layers: 0xffffffff } }) as ComboDefinition;

const BOARDS: Array<[string, TestBoard]> = [
  ["a Glove80", { fixture: "plain" }],
  ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ["the plain 36 (no RGB)", plain36Board],
];

type Bench = TestWorkbench & { io: WorkbenchIo };

/** The review window's layer change, discarded. */
function discardLayerChange({ io, state }: Bench) {
  const group = draftGroups(state()).find((g) => g.area === "layers" && g.structure);
  expect(group, "a layer change in the review window").toBeDefined();
  io.discard(group);
}

/** A board whose last two layers turn on through a combo, a tap pattern and a fork, as the keyboard holds them. */
async function withReferences(board: TestBoard, check: (bench: Bench, top: number) => Promise<void>) {
  await withTestWorkbench(board, { mode: "draft" }, async (bench) => {
    const { io, state } = bench;
    const occupied = layerMetadataOf(state())!.filter((slot) => slot.occupied).length;
    const top = occupied - 1;
    const morse = { ...state().want.morse[0], actions: [[0b10, { Key: { Hid: "Escape" } }], [0b11, { LayerOn: top }]] } as Morse;
    const fork = { ...state().want.forks[0], trigger: key("Dot"), negative_output: key("Dot"), positive_output: layerOn(top) } as Fork;
    expect(await io.setSlot("combos", 0, combo(layerOn(top)))).toMatchObject({ ok: true });
    expect(await io.setSlot("morse", 0, morse)).toMatchObject({ ok: true });
    expect(await io.setSlot("forks", 0, fork)).toMatchObject({ ok: true });
    expect(await io.applyBatch()).toEqual({ ok: true });
    expect(draftOf(state()).changes).toEqual([]);
    await check(bench as Bench, top);
  });
}

describe.each(BOARDS)("discarding a layer change on %s", (_, board) => {
  it("goes whole: the combo, tap pattern and fork the move rewrote come back, and are counted in it", async () => {
    await withReferences(board, async (bench, top) => {
      const { io, state } = bench;
      const base = state().base;
      expect(await io.moveLayer(top, 1)).toEqual({ ok: true });
      expect(state().want.combos[0]).toEqual(combo(layerOn(1)));
      // One line in the review window: the rewritten slots have no group of their own.
      expect(draftGroups(state()).map((g) => g.area)).toEqual(["layers"]);
      discardLayerChange(bench);
      expect([state().want.combos[0], state().want.morse[0], state().want.forks[0]]).toEqual([base.combos[0], base.morse[0], base.forks[0]]);
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("keeps an edit made after the move, naming the layer it named", async () => {
    await withReferences(board, async (bench, top) => {
      const { io, state } = bench;
      expect(await io.moveLayer(top, 1)).toEqual({ ok: true });
      // After the move, slot 1 is the moved layer; a new combo turns it on.
      expect(await io.setSlot("combos", 1, combo(layerOn(1), [key("E"), key("R")]))).toMatchObject({ ok: true });
      discardLayerChange(bench);
      expect(state().want.combos[1]).toEqual(combo(layerOn(top), [key("E"), key("R")]));
      expect(draftOf(state()).changes.map(({ item }) => item)).toEqual([{ kind: "slot", table: "combos", index: 1 }]);
    });
  });

  it("discards another group as the keyboard has it, where the moved layers are now", async () => {
    await withReferences(board, async (bench, top) => {
      const { io, state } = bench;
      expect(await io.moveLayer(top, 1)).toEqual({ ok: true });
      expect(await io.setSlot("combos", 0, combo(key("X")))).toMatchObject({ ok: true });
      const combos = draftGroups(state()).find((g) => g.area === "combos")!;
      io.discard(combos);
      // The keyboard's combo turns the moved layer on, which sits in slot 1 now.
      expect(state().want.combos[0]).toEqual(combo(layerOn(1)));
      expect(draftGroups(state()).map((g) => g.area)).toEqual(["layers"]);
    });
  });
});

describe("discarding an added or a deleted layer", () => {
  const facts = {
    board: null, bleProfiles: 4, cols: 2, sceneCapacity: 8, ruleCapacity: 4, activeLayers: [], compiledScenes: [], compiledRules: [],
    ledNodes: {}, labels: noLabels(), macroSpace: null, holdTriggerCapacity: null,
  } as OperationFacts;
  /** Two columns, three used layers of four (the free one cleared, as a layer rewrite leaves it); Base, a combo and a macro turn on Sym. */
  const keyboard = (): KeyboardImage => {
    const image = layout()
      .layer("Base", row("MO(2) A"))
      .layer("Nav", row("B --"))
      .layer("Sym", row("C --"))
      .vacant()
      .combo(combo(layerOn(2)))
      .combo(combo("No" as KeyAction, []))
      .with({ behaviorOptions: { tri_layer: undefined } as never, macroOps: [[{ Tap: { LayerOn: 2 } }]] })
      .build();
    return { ...image, layers: image.layers.map((keys, layer) => (layer === 3 ? row("__ __") : keys)) };
  };
  const after = (name: "add_layer" | "delete_layer", input: unknown, on = keyboard()): KeyboardImage => {
    const result = runOperation(name, on, input as never, facts);
    if (!result.ok) throw new Error(result.message);
    return result.image;
  };
  const stateOf = (want: KeyboardImage) => testState({ bundle: { caps: { num_layers: 4, num_cols: 2 } }, state: { base: keyboard(), want } });
  const discarded = (state: ReturnType<typeof stateOf>) => {
    const group = draftGroups(state).find((g) => g.area === "layers" && g.structure)!;
    return makeWorkbenchReducer(2)(state, { type: "wantSet", values: discardValues(state, group) });
  };

  it("brings a deleted layer back, with the key, the combo and the macro the delete rewrote", () => {
    const deleted = stateOf(after("delete_layer", { layer: 1 }));
    expect(deleted.want.layers[0][0]).toEqual(layerOn(1));
    expect(deleted.want.combos[0]).toEqual(combo(layerOn(1)));
    expect(deleted.want.macroOps).toEqual([[{ Tap: { LayerOn: 1 } }]]);
    expect(draftGroups(deleted).map((g) => g.area)).toEqual(["layers"]);
    expect(draftOf(discarded(deleted)).changes).toEqual([]);
  });

  it("takes an added layer away, and what names it goes back to the keyboard's", () => {
    const added = after("add_layer", { name: "Extra", after: 0 });
    const named = { ...added, combos: [added.combos[0], combo(layerOn(1), [key("E"), key("R")])] };
    const state = stateOf(named);
    expect(state.want.combos[0]).toEqual(combo(layerOn(3)));
    expect(draftGroups(state).map((g) => g.area)).toEqual(["combos", "layers"]);
    expect(draftOf(discarded(state)).changes).toEqual([]);
  });
});

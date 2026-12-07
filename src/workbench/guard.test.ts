import { describe, expect, it } from "vitest";
import type { ComboDefinition, Fork, KeyAction } from "../model/action-types";
import { withTestWorkbench, type TestBoard } from "../test/harness";
import { plain36Board } from "../session/mock/plain36";
import { glove80Board } from "../session/mock/glove80";
import { layerMetadataOf } from "../model/wanted";
import { passEverything } from "./apply";

const layerOn = (layer: number): KeyAction => ({ Single: { LayerOn: layer } }) as KeyAction;

/** The keys on layer 0 that turn layer 1 on, alone or on hold. */
function waysToLayer1(layers: KeyAction[][]): number[] {
  return (layers[0] ?? []).flatMap((action, index) => (JSON.stringify(action).includes('"LayerOn":1}') ? [index] : []));
}

const BOARDS: Array<[string, TestBoard]> = [
  ["a Glove80", { fixture: "plain" }],
  ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ["the plain 36 (no RGB)", plain36Board],
];

describe("Guard is the io's judge unless a caller passes another", () => {
  it.each(BOARDS)("on %s, refuses a key pointing at a layer that does not exist", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state, bundle }) => {
      const missing = layerOn(bundle.caps.num_layers + 3);
      const result = await io.writeKeys([{ layer: 0, row: 0, col: 0, action: missing }]);
      expect(result).toMatchObject({ ok: false, guarded: true });
      expect(state().want.layers[0][0]).not.toEqual(missing);
    });
  });

  it.each(BOARDS)("on %s, refuses what it would ask about, as nobody is there to answer", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state, bundle }) => {
      const cols = bundle.caps.num_cols;
      const ways = waysToLayer1(state().want.layers);
      expect(ways.length).toBeGreaterThan(0);
      const cut = ways.map((index) => ({ layer: 0, row: Math.floor(index / cols), col: index % cols, action: "No" as KeyAction }));
      expect(await io.writeKeys(cut)).toMatchObject({ ok: false, guarded: true });
      expect(waysToLayer1(state().want.layers)).toEqual(ways);
    });
  });

  // ADR 0061: what a combo sends turns a layer on; its trigger keys do not.
  const combo = (actions: KeyAction[], output: KeyAction) =>
    ({ Actions: { actions, output, layers: 0xffffffff } }) as unknown as ComboDefinition;
  const plainKey = (code: string) => ({ Single: { Key: { Hid: code } } }) as KeyAction;
  const cutWaysToLayer1 = (layers: KeyAction[][], cols: number) =>
    waysToLayer1(layers).map((index) => ({ layer: 0, row: Math.floor(index / cols), col: index % cols, action: "No" as KeyAction }));

  it.each(BOARDS)("on %s, keeps a layer reachable through a combo's output", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state, bundle }) => {
      expect(await io.setSlot("combos", 0, combo([plainKey("Q"), plainKey("W")], layerOn(1)))).toMatchObject({ ok: true });
      expect(await io.writeKeys(cutWaysToLayer1(state().want.layers, bundle.caps.num_cols))).toMatchObject({ ok: true });
      expect(waysToLayer1(state().want.layers)).toEqual([]);
    });
  });

  it.each(BOARDS)("on %s, does not count a combo's trigger key as a way to a layer", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state, bundle }) => {
      expect(await io.setSlot("combos", 0, combo([plainKey("Q"), layerOn(1)], plainKey("X")))).toMatchObject({ ok: true });
      const ways = waysToLayer1(state().want.layers);
      expect(await io.writeKeys(cutWaysToLayer1(state().want.layers, bundle.caps.num_cols))).toMatchObject({ ok: false, guarded: true });
      expect(waysToLayer1(state().want.layers)).toEqual(ways);
    });
  });

  // A move judged slot by slot put an unreachable layer where a reachable one
  // was, and Guard said the move cut a layer off: here the top layer is turned
  // on from everywhere by a fork, the default layer is the second, and the
  // layers below it are reached from none of them.
  it.each(BOARDS)("on %s, never refuses moving a layer to another slot", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state }) => {
      const used = layerMetadataOf(state())!.filter((slot) => slot.occupied).length;
      const top = used - 1;
      const fork = { ...state().want.forks[0], trigger: plainKey("Dot"), negative_output: plainKey("Dot"), positive_output: layerOn(top) } as Fork;
      expect(await io.setSlot("forks", 0, fork)).toMatchObject({ ok: true });
      io.setDefaultLayer(1);
      expect(await io.applyBatch()).toEqual({ ok: true });
      for (let from = 0; from < used; from += 1) {
        for (let to = 0; to < used; to += 1) {
          if (from === to) continue;
          expect(await io.moveLayer(from, to), `layer ${from} to ${to}`).toEqual({ ok: true });
          expect(await io.travel("undo"), `undoing layer ${from} to ${to}`).toEqual({ ok: true });
        }
      }
    });
  });

  it("lets a layer move on the simulated Glove80, whose default layer leaves others unreached", async () => {
    const board = { ...glove80Board, compiledScenes: [], conditionalScenes: [] };
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state }) => {
      expect(state().want.defaultLayer).toBe(1);
      const fork = { ...state().want.forks[0], positive_output: layerOn(3) } as Fork;
      expect(await io.setSlot("forks", 0, fork)).toMatchObject({ ok: true });
      expect(await io.moveLayer(3, 1)).toEqual({ ok: true });
      expect(await io.travel("undo")).toEqual({ ok: true });
    });
  });

  it("lets everything through when a test asks for it", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft", io: { judge: passEverything } }, async ({ io, state, bundle }) => {
      const missing = layerOn(bundle.caps.num_layers + 3);
      expect(await io.writeKeys([{ layer: 0, row: 0, col: 0, action: missing }])).toMatchObject({ ok: true });
      expect(state().want.layers[0][0]).toEqual(missing);
    });
  });
});

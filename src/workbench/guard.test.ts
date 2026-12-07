import { describe, expect, it } from "vitest";
import type { KeyAction } from "../model/action-types";
import { withTestWorkbench, type TestBoard } from "../test/harness";
import { plain36Board } from "../session/mock/plain36";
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

  it("lets everything through when a test asks for it", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft", io: { judge: passEverything } }, async ({ io, state, bundle }) => {
      const missing = layerOn(bundle.caps.num_layers + 3);
      expect(await io.writeKeys([{ layer: 0, row: 0, col: 0, action: missing }])).toMatchObject({ ok: true });
      expect(state().want.layers[0][0]).toEqual(missing);
    });
  });
});

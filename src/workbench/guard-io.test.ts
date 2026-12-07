// Guard's key-write gate without a screen (the plain voice): what a Flow or
// WebMCP caller gets. The screen's voice is tested in ui/guard/guardIo.test.ts.

import { describe, expect, it } from "vitest";
import type { KeyAction } from "../model/action-types";
import { testState } from "../test/state";
import { guardKeyWrites } from "./guard-io";
import type { KeyWrite, WorkbenchIo } from "./io";

const key = (code: string): KeyAction => ({ Single: { Key: { Hid: code } } }) as KeyAction;
const mo = (layer: number): KeyAction => ({ Single: { LayerOn: layer } }) as KeyAction;

/** A two-column board whose layer 0 holds a letter and the only way to layer 1. */
function setup(layers: KeyAction[][] = [[key("A"), mo(1)], [key("B"), "No"]], base?: KeyAction[][]) {
  const writes: KeyWrite[] = [];
  const state = testState({ bundle: { caps: { num_cols: 2, num_layers: 2 } }, state: { want: { layers }, base: base ? { layers: base } : {} } });
  const inner = {
    setKey: async (layer: number, row: number, col: number, action: KeyAction) => {
      writes.push({ layer, row, col, action });
      return { ok: true };
    },
    applyBatch: async () => {
      writes.push({ layer: -1, row: 0, col: 0, action: "No" });
      return { ok: true };
    },
  } as Partial<WorkbenchIo> as WorkbenchIo;
  return { io: guardKeyWrites(inner, 2, () => state), writes };
}

describe("the key-write guard, with nobody to ask", () => {
  it("refuses a key that cuts a layer off, and writes nothing", async () => {
    const { io, writes } = setup();
    expect(await io.setKey(0, 0, 1, key("C"))).toEqual({ ok: false, message: "Nothing was changed: it cuts layers off, and nobody was asked", guarded: true });
    expect(writes).toEqual([]);
  });

  it("stops a key that points at a layer that does not exist", async () => {
    const { io, writes } = setup();
    expect(await io.setKey(0, 0, 0, mo(5))).toMatchObject({ ok: false, guarded: true });
    expect(writes).toEqual([]);
  });

  it("writes a key that breaks nothing, and does not send one the keyboard already holds", async () => {
    const { io, writes } = setup();
    expect(await io.setKey(0, 0, 0, key("A"))).toEqual({ ok: true });
    expect(writes).toEqual([]);
    expect(await io.setKey(0, 0, 0, key("Z"))).toEqual({ ok: true });
    expect(writes).toHaveLength(1);
  });

  it("keeps a broken draft off the keyboard at Send", async () => {
    const { io, writes } = setup([[mo(7), mo(1)], [key("B"), "No"]], [[key("A"), mo(1)], [key("B"), "No"]]);
    expect(await io.applyBatch()).toMatchObject({ ok: false, guarded: true });
    expect(writes).toEqual([]);
  });
});

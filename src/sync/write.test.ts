import { describe, expect, it } from "vitest";
import { mockProvider, storedSegmentsOf } from "../session/mock/board";
import { glove80Board } from "../session/mock/glove80";
import { plain36Board } from "../session/mock/plain36";
import { openOfflineDocument } from "../session/offline/document";
import { fixtureText } from "../test/harness";
import type { RynkSession } from "../session/types";
import type { KeyAction, MacroOp } from "../vendor/rynk-wasm/rynk_wasm";
import { planSync, readImage, SyncStopped, syncTo, type KeyboardImage } from "./index";
import { compileStudioProgram } from "../model/lighting/program-compile";
import { defaultParams, parseStudioEffect, STARTER_EFFECT } from "../model/lighting/studio";

const FEATURES = { scenesSupported: true, conditionalScenesSupported: true, pointingSupported: false, lightingOutputSupported: false, layerMetadata: true };
const COLS = glove80Board.capabilities.num_cols;
const key = (code: string): KeyAction => ({ Single: { Key: { Hid: code as never } } });

const open = () => mockProvider(glove80Board).connect();

type Change = [layer: number, row: number, col: number, action: KeyAction];

function withKeys(image: KeyboardImage, changes: Change[]): KeyboardImage {
  const layers = image.layers.map((cells) => [...cells]);
  for (const [layer, row, col, action] of changes) layers[layer][row * COLS + col] = action;
  return { ...image, layers };
}

/** The session with its row writes listed as [layer, row]; `fails` rejects a write. */
function recording(session: RynkSession, fails: (layer: number, row: number) => boolean = () => false) {
  const rows: [layer: number, row: number][] = [];
  const recorded: RynkSession = {
    ...session,
    keymap: {
      ...session.keymap,
      setRows: (layer, row, actions) => {
        if (fails(layer, row)) return Promise.reject(new Error("link dropped"));
        rows.push([layer, row]);
        return session.keymap.setRows(layer, row, actions);
      },
    },
  };
  return { recorded, rows };
}

/** A macro that types one character. */
const types = (char: string): MacroOp[] => [{ Char: char.charCodeAt(0) }];
const runs = (macro: number): KeyAction => ({ Single: { TriggerMacro: macro } }) as KeyAction;

/** The session with its macro and row writes listed in the order they reach the board. */
function ordered(session: RynkSession) {
  const writes: string[] = [];
  const recorded: RynkSession = {
    ...session,
    macros: { ...session.macros, write: (ops) => (writes.push("macros"), session.macros.write(ops)) },
    keymap: { ...session.keymap, setRows: (layer, row, actions) => (writes.push(`keys ${layer}:${row}`), session.keymap.setRows(layer, row, actions)) },
  };
  return { recorded, writes };
}

/** The boards the macro order is checked on: the plain 36, the plain fixture without lighting or pointing, the Glove80. */
const BOARDS: [name: string, open: () => Promise<RynkSession>][] = [
  ["the plain 36", () => mockProvider(plain36Board).connect()],
  ["the plain fixture", async () => openOfflineDocument(fixtureText("plain"), { lighting: false, pointing: false }).session],
  ["the Glove80", open],
];

describe.each(BOARDS)("the macro region on %s", (_name, connect) => {
  // Keys and macros only: the plain boards have no lighting.
  const features = { ...FEATURES, scenesSupported: false, conditionalScenesSupported: false, macros: true };
  /** `image` with these cells set, by [row, col] on layer 0. */
  async function setKeys(session: RynkSession, image: KeyboardImage, cells: [row: number, col: number, action: KeyAction][]) {
    const { num_cols: cols } = await session.device.capabilities();
    const base = [...image.layers[0]];
    for (const [row, col, action] of cells) base[row * cols + col] = action;
    return { ...image, layers: [base, ...image.layers.slice(1)] };
  }

  it("goes before the keys when it shrinks and reworks a macro it keeps", async () => {
    const session = await connect();
    const start = await readImage(session, features);
    await syncTo(session, start, await setKeys(session, { ...start, macroOps: [types("a"), types("b")] }, [[0, 0, runs(0)], [1, 0, runs(1)]]), features);
    const now = await readImage(session, features);
    // Macro 0 goes and macro 1 takes its place: the key that ran macro 1 now runs macro 0.
    const want = await setKeys(session, { ...now, macroOps: [types("b")] }, [[0, 0, key("F13")], [1, 0, runs(0)]]);
    const { recorded, writes } = ordered(session);
    const { readback } = await syncTo(recorded, now, want, features);
    expect(writes).toEqual(["macros", "keys 0:0", "keys 0:1"]);
    expect(readback.macroOps).toEqual(want.macroOps);
    await session.close();
  });

  it("goes after the keys when it only drops macros from its end", async () => {
    const session = await connect();
    const start = await readImage(session, features);
    await syncTo(session, start, { ...start, macroOps: [types("a"), types("b")] }, features);
    const now = await readImage(session, features);
    const want = await setKeys(session, { ...now, macroOps: [types("a")] }, [[0, 0, key("F13")]]);
    const { recorded, writes } = ordered(session);
    await syncTo(recorded, now, want, features);
    expect(writes).toEqual(["keys 0:0", "macros"]);
    await session.close();
  });
});

describe("syncTo", () => {
  it("loads an effect program and reads it back", async () => {
    const effect = parseStudioEffect(STARTER_EFFECT);
    if ("error" in effect) throw new Error(effect.error);
    const compiled = compileStudioProgram(effect, defaultParams(effect), { loopMs: 0 });
    if ("error" in compiled) throw new Error(compiled.error);
    const session = await open();
    const features = { ...FEATURES, program: true };
    const now = await readImage(session, features);
    expect(now.program).toEqual([]);
    const { readback } = await syncTo(session, now, { ...now, program: [...compiled.bytes] }, features);
    expect(readback.program).toEqual([...compiled.bytes]);
  });

  it("stores only the rows that change and reads back what was wanted", async () => {
    const session = await open();
    const now = await readImage(session, FEATURES);
    const want = withKeys(now, [[0, 0, 0, key("F13")], [0, 0, 1, key("F14")], [1, 2, 12, key("F15")]]);
    const before = storedSegmentsOf(session);
    const { readback, stored } = await syncTo(session, now, want, FEATURES);
    expect(stored).toBe(2);
    expect(storedSegmentsOf(session) - before).toBe(2);
    expect(planSync(readback, want, COLS)).toEqual([]);
  });

  it("writes scattered changes in one row as one row, the rest of it as it was", async () => {
    const session = await open();
    const now = await readImage(session, FEATURES);
    const want = withKeys(now, [0, 2, 4, 6, 8, 10, 12].map((col): Change => [0, 3, col, key("F13")]));
    const { recorded, rows } = recording(session);
    const before = storedSegmentsOf(session);
    const { readback } = await syncTo(recorded, now, want, FEATURES);
    expect(rows).toEqual([[0, 3]]);
    expect(storedSegmentsOf(session) - before).toBe(1);
    expect(readback.layers).toEqual(want.layers);
  });

  it("writes one row per row that holds a change and no other", async () => {
    const session = await open();
    const now = await readImage(session, FEATURES);
    const want = withKeys(now, [[0, 1, 4, key("F13")], [3, 5, 0, key("F14")], [3, 5, 13, key("F15")]]);
    const { recorded, rows } = recording(session);
    const before = storedSegmentsOf(session);
    await syncTo(recorded, now, want, FEATURES);
    expect(rows).toEqual([[0, 1], [3, 5]]);
    expect(storedSegmentsOf(session) - before).toBe(2);
  });

  it("stores nothing when the keyboard already holds the layout", async () => {
    const session = await open();
    const now = await readImage(session, FEATURES);
    const before = storedSegmentsOf(session);
    expect((await syncTo(session, now, now, FEATURES)).stored).toBe(0);
    expect(storedSegmentsOf(session)).toBe(before);
  });

  it("names the row that stopped, and resumes by planning again: nothing is stored twice", async () => {
    const session = await open();
    const now = await readImage(session, FEATURES);
    const want = withKeys(now, [[0, 0, 0, key("F13")], [2, 1, 5, key("F14")], [2, 4, 0, key("F15")]]);
    let failures = 1;
    const { recorded: flaky } = recording(session, (layer, row) => layer === 2 && row === 1 && failures-- > 0);
    const before = storedSegmentsOf(session);
    const stopped = await syncTo(flaky, now, want, FEATURES).catch((error: unknown) => error);
    expect(stopped).toBeInstanceOf(SyncStopped);
    expect(stopped).toMatchObject({ done: 1, total: 3, step: { kind: "keys", layer: 2, row: 1 }, message: "link dropped" });
    const fresh = await readImage(session, FEATURES);
    expect(planSync(fresh, want, COLS)).toEqual([
      { kind: "keys", layer: 2, row: 1, actions: want.layers[2].slice(COLS, 2 * COLS) },
      { kind: "keys", layer: 2, row: 4, actions: want.layers[2].slice(4 * COLS, 5 * COLS) },
    ]);
    await syncTo(flaky, fresh, want, FEATURES);
    expect(storedSegmentsOf(session) - before).toBe(3);
  });
});

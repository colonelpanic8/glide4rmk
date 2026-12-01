import { describe, expect, it } from "vitest";
import "../test/wasm";
import { mockProvider, type BoardSpec } from "./mock/board";
import { glove80Board } from "./mock/glove80";
import { ortho60Board } from "./mock/ortho60";
import { plain36Board } from "./mock/plain36";
import { stub48Board } from "./mock/stub48";
import { runContract, SESSION_CONTRACT } from "./contract";
import type { RynkSession } from "./types";
import { openOfflineBoard } from "./offline/board";

const BOARDS: Array<[string, BoardSpec]> = [
  ["Glove80", glove80Board],
  ["ortho 60", ortho60Board],
  ["stub 48", stub48Board],
  ["plain 36 (no RGB)", plain36Board],
];

async function withSession(board: BoardSpec, check: (session: RynkSession) => Promise<void>) {
  const session = await mockProvider(board).connect();
  try {
    await check(session);
  } finally {
    await session.close();
  }
}

describe.each(BOARDS)("the session contract on the simulated %s", (_, board) => {
  it.each(SESSION_CONTRACT.map((promise) => [promise.id, promise] as const))("%s", async (_, promise) => {
    await withSession(board, async (session) => {
      const caps = await session.device.capabilities();
      if (promise.appliesTo && !(await promise.appliesTo(caps, session))) return;
      await promise.check(session, caps);
    });
  });

  it("is kept whole, and the writes put back what they changed", async () => {
    await withSession(board, async (session) => {
      const keymap = await session.keymap.readAll();
      const behavior = await session.behavior.get();
      const results = await runContract(session, { writes: true });
      expect(results.filter((one) => one.outcome === "broken")).toEqual([]);
      expect(await session.keymap.readAll()).toEqual(keymap);
      expect(await session.behavior.get()).toEqual(behavior);
    });
  });
});

const FILES = [
  ["glove80", "glove80", {}],
  ["go60", "go60", {}],
  ["glove80 without lighting or pointing", "glove80", { lighting: false, pointing: false }],
] as const;

describe.each(FILES)("the session contract on a %s layout file", (_, board, options) => {
  it("is kept whole, and the writes put back what they changed", async () => {
    const session = openOfflineBoard(board, undefined, options);
    const keymap = await session.keymap.readAll();
    const results = await runContract(session, { writes: true });
    expect(results.filter((one) => one.outcome === "broken")).toEqual([]);
    expect(await session.keymap.readAll()).toEqual(keymap);
  });
});

describe("the contract itself", () => {
  it("writes nothing unless asked", async () => {
    await withSession(glove80Board, async (session) => {
      const results = await runContract(session);
      for (const promise of SESSION_CONTRACT.filter((one) => one.writes)) {
        expect(results.find((one) => one.id === promise.id)?.outcome).toBe("skipped");
      }
    });
  });

  it("finds a broken promise", async () => {
    await withSession(glove80Board, async (session) => {
      const readAll = session.keymap.readAll.bind(session.keymap);
      session.keymap.readAll = async () => (await readAll()).slice(1);
      const results = await runContract(session);
      expect(results.find((one) => one.id === "keymap-shape")).toMatchObject({ outcome: "broken" });
    });
  });

  it("runs the Bluetooth, pointing and lighting-table promises where they apply, and skips the rest", async () => {
    const outcomes = async (board: BoardSpec) => {
      let found: Record<string, string> = {};
      await withSession(board, async (session) => {
        found = Object.fromEntries((await runContract(session, { writes: true })).map((one) => [one.id, one.outcome]));
      });
      return found;
    };
    const glove = await outcomes(glove80Board);
    for (const id of ["bluetooth-profiles", "bluetooth-switch", "pointing-config", "pointing-round-trip", "lighting-tables-sized"]) expect(glove[id], id).toBe("kept");
    const plain = await outcomes(plain36Board);
    for (const id of ["bluetooth-profiles", "bluetooth-switch", "pointing-config", "lighting-tables-sized"]) expect(plain[id], id).toBe("kept");
    expect(plain["pointing-round-trip"]).toBe("skipped");
  });

  it("finds a keyboard that reports more Bluetooth profiles than it counts, or a rule table past its capacity", async () => {
    await withSession(glove80Board, async (session) => {
      const status = session.device.connectionStatus.bind(session.device);
      session.device.connectionStatus = async () => {
        const real = await status();
        return { ...real, ble: [...real.ble, { state: "Inactive", bonded: false }] };
      };
      const rules = session.lighting.conditionalScenes.status.bind(session.lighting.conditionalScenes);
      const read = session.lighting.conditionalScenes.read.bind(session.lighting.conditionalScenes);
      session.lighting.conditionalScenes.status = async () => ({ ...(await rules()), capacity: 1, cell_len: 2 });
      session.lighting.conditionalScenes.read = async () => [...(await read()), ...(await read())].slice(0, 2);
      const results = await runContract(session);
      expect(results.find((one) => one.id === "bluetooth-profiles")).toMatchObject({ outcome: "broken" });
      expect(results.find((one) => one.id === "lighting-tables-sized")).toMatchObject({ outcome: "broken" });
    });
  });

  it("checks that a keyboard without lighting says so", async () => {
    await withSession(plain36Board, async (session) => {
      const results = await runContract(session);
      expect(results.find((one) => one.id === "no-lighting-says-so")).toMatchObject({ outcome: "kept" });
    });
  });
});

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
      if (promise.appliesTo && !promise.appliesTo(caps)) return;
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

describe.each(["glove80", "go60"] as const)("the session contract on a %s layout file", (board) => {
  it("is kept whole, and the writes put back what they changed", async () => {
    const session = openOfflineBoard(board);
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

  it("checks that a keyboard without lighting says so", async () => {
    await withSession(plain36Board, async (session) => {
      const results = await runContract(session);
      expect(results.find((one) => one.id === "no-lighting-says-so")).toMatchObject({ outcome: "kept" });
    });
  });
});

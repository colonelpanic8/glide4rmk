import { describe, expect, it } from "vitest";
import type { KeyAction } from "../model/action-types";
import { withTestWorkbench, type TestBoard } from "../test/harness";
import { plain36Board } from "../session/mock/plain36";
import type { RynkSession } from "../session/types";

/** A key as the keyboard holds it, read fresh. */
async function keyOn(session: RynkSession, layer: number, index: number): Promise<KeyAction | undefined> {
  return (await session.keymap.readAll())[layer]?.actions[index];
}

const key = (hid: string) => ({ Single: { Key: { Hid: hid } } }) as unknown as KeyAction;

const BOARDS: Array<[string, TestBoard]> = [
  ["a Glove80", { fixture: "plain" }],
  ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ["the plain 36 (no RGB)", plain36Board],
];

describe("Live's single edits go through Send's path (todo 2)", () => {
  it.each(BOARDS)("on %s, a key is one commit, written and kept, and one Undo step", async (_, board) => {
    await withTestWorkbench(board, { mode: "live" }, async ({ io, session, state }) => {
      expect(await io.setKey(0, 0, 0, key("F13"))).toEqual({ ok: true });
      expect(await keyOn(session, 0, 0)).toEqual(key("F13"));
      expect(state().history.past).toHaveLength(1);
      expect(await io.travel("undo")).toMatchObject({ ok: true });
      expect(await keyOn(session, 0, 0)).not.toEqual(key("F13"));
    });
  });

  it.each(BOARDS)("on %s, a key changed on the keyboard meanwhile is not overwritten by an edit beside it", async (_, board) => {
    await withTestWorkbench(board, { mode: "live" }, async ({ io, session }) => {
      await session.keymap.setKey(0, 0, 1, key("F14"));
      expect(await io.setKey(0, 0, 0, key("F13"))).toEqual({ ok: true });
      expect(await keyOn(session, 0, 1)).toEqual(key("F14"));
      expect(await keyOn(session, 0, 0)).toEqual(key("F13"));
    });
  });

  it.each(BOARDS)("on %s, the behavior timing reaches the keyboard as commits", async (_, board) => {
    await withTestWorkbench(board, { mode: "live" }, async ({ io, session, state }) => {
      const config = { ...(await session.behavior.get()), oneshot_timeout_ms: 1234 } as never;
      expect(await io.setBehavior(config)).toEqual({ ok: true });
      expect(await session.behavior.get()).toMatchObject({ oneshot_timeout_ms: 1234 });
      expect(state().history.past.length).toBeGreaterThan(0);
    });
  });
});

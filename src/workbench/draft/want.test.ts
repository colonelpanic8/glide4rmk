// What you want is stored (ADR 0058): on each kind of board, a Draft edit sets
// `state.want`, Send makes the base what you want, and Undo takes it back.

import { describe, expect, it } from "vitest";
import type { KeyAction } from "../../model/action-types";
import { withTestWorkbench, type TestBoard } from "../../test/harness";
import { plain36Board } from "../../session/mock/plain36";
import { draftOf } from "./want";

const key = (hid: string) => ({ Single: { Key: { Hid: hid } } }) as unknown as KeyAction;

const BOARDS: Array<[string, TestBoard]> = [
  ["a Glove80", { fixture: "plain" }],
  ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ["the plain 36 (no RGB)", plain36Board],
];

describe("what you want, stored", () => {
  it.each(BOARDS)("on %s, a Draft edit is in want, Send makes it the base, Undo takes it back", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, session, state }) => {
      const before = state().want.layers[0][0];
      expect(await io.setKey(0, 0, 0, key("F13"))).toEqual({ ok: true });
      expect(state().want.layers[0][0]).toEqual(key("F13"));
      expect(state().base.layers[0][0]).toEqual(before);
      expect(draftOf(state()).changes).toHaveLength(1);

      expect(await io.applyBatch()).toEqual({ ok: true });
      expect((await session.keymap.readAll())[0].actions[0]).toEqual(key("F13"));
      expect(state().base.layers[0][0]).toEqual(key("F13"));
      expect(draftOf(state()).changes).toEqual([]);

      expect(await io.travel("undo")).toMatchObject({ ok: true });
      expect(state().want.layers[0][0]).toEqual(before);
      expect(draftOf(state()).changes).toHaveLength(1);
    });
  });
});

import { describe, expect, it } from "vitest";
import type { LightingOverlayCell } from "../vendor/rynk-wasm/rynk_wasm";
import { withTestWorkbench, type TestBoard } from "../test/harness";
import { plain36Board } from "../session/mock/plain36";
import { draftGroups, draftSize } from "./draft/changes";
import { lightingDraftFor } from "./lighting-drafts";

const red = { led_id: 3, effect: { Solid: { r: 255, g: 0, b: 0 } } } as unknown as LightingOverlayCell;

const WITHOUT_RGB: Array<[string, TestBoard]> = [
  ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ["the plain 36", plain36Board],
];

describe("the io's draft edits", () => {
  it("paints, then drops, on a Glove80", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ io, state }) => {
      expect(io.paintLights(0, [red])).toEqual({ ok: true });
      expect(lightingDraftFor(state(), 0)[3]).toBeDefined();
      expect(draftSize(draftGroups(state()))).toBeGreaterThan(0);
      io.discard();
      expect(draftSize(draftGroups(state()))).toBe(0);
    });
  });

  it.each(WITHOUT_RGB)("on %s, refuses lights, rules and pointing and leaves the draft empty", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state }) => {
      expect(io.paintLights(0, [red], [4])).toMatchObject({ ok: false });
      expect(io.setLayerLights(0, [red])).toMatchObject({ ok: false });
      expect(io.setRules([])).toMatchObject({ ok: false });
      expect(io.setPointing({} as never)).toMatchObject({ ok: false });
      expect(draftSize(draftGroups(state()))).toBe(0);
    });
  });
});

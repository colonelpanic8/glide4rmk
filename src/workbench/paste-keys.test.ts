// paste_keys on a real layout: TailorKey for RMK on a Glove80, whose home row
// holds tap-holds with a timing profile per finger. Copied into its own layout
// the keys keep their profiles; into another Glove80 layout the profiles come
// with them. Each paste is one Undo step; one that does not land changes nothing.

import { describe, expect, it } from "vitest";
import { serializeKeyClip } from "../model/clip";
import { copyKeys } from "../operations";
import { withTestWorkbench } from "../test/harness";
import { withTailorKey } from "../test/tailorkey";
import { wantOf } from "./draft/want";
import type { WorkbenchState } from "../model/workbench-state";

const COLS = 14;
const at = (state: WorkbenchState, layer: number, row: number, col: number) => wantOf(state).layers[layer][row * COLS + col];
// The left home row, A to G, and X below it.
const LEFT_HOME = [1, 2, 3, 4, 5].map((col) => ({ row: 3, col }));
const copied = (state: WorkbenchState) =>
  serializeKeyClip(copyKeys(wantOf(state), { board: "glove80", cols: COLS, labels: state.labels }, 0, [...LEFT_HOME, { row: 4, col: 2 }]));

describe("paste_keys on TailorKey", () => {
  it("keeps the shape and the keys' own profiles in their own layout, as one Undo step", async () => {
    await withTailorKey(async (io, state) => {
      const text = copied(state());
      const before = wantOf(state());
      expect(await io.apply("paste_keys", { layer: 3, row: 1, col: 1, text })).toEqual({ ok: true });
      const after = wantOf(state());
      expect([1, 2, 3, 4, 5].map((col) => at(state(), 3, 1, col))).toEqual([1, 2, 3, 4, 5].map((col) => at(state(), 0, 3, col)));
      expect(at(state(), 3, 2, 2)).toEqual(at(state(), 0, 4, 2));
      expect(after.morseProfiles).toEqual(before.morseProfiles);
      expect(after.layers.filter((_, layer) => layer !== 3)).toEqual(before.layers.filter((_, layer) => layer !== 3));

      expect(await io.travel("undo")).toEqual({ ok: true });
      expect(wantOf(state()).layers).toEqual(before.layers);
    });
  });

  it("brings the profiles into another Glove80 layout and points the keys at the copies", async () => {
    let text = "";
    let source: WorkbenchState | null = null;
    await withTailorKey(async (_io, state) => {
      source = state();
      text = copied(source);
    });
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ io, state }) => {
      expect(await io.apply("paste_keys", { layer: 0, row: 3, col: 1, text })).toEqual({ ok: true });
      const image = wantOf(state());
      const names = image.morseProfiles?.flatMap((entry) => (entry ? [entry.name] : []));
      expect(names).toEqual(["HRM_pinky_v1_TK", "HRM_ring_v1_TK", "HRM_middle_v1_TK", "HRM_index_v1_TK"]);
      // A's pinky profile was slot 3 in TailorKey; here it is the first copy.
      const tapHold = (action: unknown) => (action as { TapHold: [unknown, unknown, number] }).TapHold;
      expect(tapHold(image.layers[0][3 * COLS + 1])[2]).toBe(0);
      const pinky = wantOf(source!).morseProfiles?.[3]?.profile;
      expect(image.morseProfiles?.[0]?.profile).toEqual(pinky);
      expect([1, 2, 3, 4].map((col) => tapHold(image.layers[0][3 * COLS + col])[2])).toEqual([0, 1, 2, 3]);
    });
  });

  it("refuses a paste that would land off the keyboard, changing nothing", async () => {
    await withTailorKey(async (io, state) => {
      const text = copied(state());
      const before = wantOf(state());
      const result = await io.apply("paste_keys", { layer: 3, row: 3, col: 12, text });
      expect(result).toEqual({
        ok: false,
        message: "3 of the 6 keys would land off the keyboard, so nothing was pasted. Select a key further left for the top-left key.",
      });
      expect(wantOf(state())).toEqual(before);
    });
  });
});

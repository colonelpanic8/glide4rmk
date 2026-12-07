import { describe, expect, it } from "vitest";
import type { KeyAction } from "../../vendor/rynk-wasm/rynk_wasm";
import { testState } from "../../test/state";
import type { WorkbenchState } from "../../model/workbench-state";
import { withStatusLight } from "../../model/lighting/status-light";
import { makeWorkbenchReducer } from "../reducer";
import { discardValues, draftGroups, draftSize, draftSnapshot, keptPatch, parseStoredDraft } from "./changes";
import { draftOf } from "./base";
import { lightingDraftFor } from "../lighting-drafts";
import type { KeyboardImage } from "../../sync";

const A = { Single: { Key: { Hid: "A" } } } as unknown as KeyAction;
const B = { Single: { Key: { Hid: "B" } } } as unknown as KeyAction;
const RED = { r: 255, g: 0, b: 0 };
const cell = (led_id: number) => ({ led_id, effect: { Solid: { color: RED } }, ttl_ms: undefined });
const nothing = [["No", "No"], ["No", "No"]] as KeyAction[][];

/** A two-layer, two-key board whose keyboard holds nothing; `want` is what you want. */
function state(want: Partial<KeyboardImage> = {}): WorkbenchState {
  return testState({
    bundle: { caps: { num_layers: 2, num_cols: 2 } },
    state: { want: { layers: nothing, ...want }, base: { layers: nothing, scenes: [], runtimeConditionalScenes: [] } },
  });
}
/** A light of layer `layer` on LED `led_id`, as a scene table holds it. */
const scene = (layer: number, led_id: number) => ({ layer, led_id, effect: { Solid: { color: RED } } });
const keys = { layers: [[A, B], [A, "No"]] as KeyAction[][] };
const reduce = makeWorkbenchReducer(2);

describe("the draft", () => {
  it("is empty when nothing waits for the keyboard", () => {
    expect(draftGroups(state())).toEqual([]);
    expect(draftSnapshot(state())).toBeNull();
  });

  it("groups drafted keys per layer, lighting per layer, and the lock and battery lights", () => {
    const rules = withStatusLight([], 1, 7, { kind: "lock", lock: "caps_lock", on: RED, off: null });
    const groups = draftGroups(state({ ...keys, scenes: [scene(1, 4), scene(1, 5)], runtimeConditionalScenes: rules }));
    expect(groups).toEqual([
      { area: "keys", layer: 0, count: 2 },
      { area: "keys", layer: 1, count: 1 },
      { area: "lighting", layer: 1, count: 2 },
      { area: "lightRules", count: 1 },
    ]);
    expect(draftSize(groups)).toBe(6);
  });

  it("lets one group go back to what the keyboard holds", () => {
    const drafted = state({ ...keys, scenes: [scene(1, 4)] });
    const back = reduce(drafted, { type: "wantSet", values: discardValues(drafted, { area: "keys", layer: 0, count: 2 }) });
    expect(back.want.layers).toEqual([["No", "No"], [A, "No"]]);
    expect(draftGroups(back).map((group) => group.area)).toEqual(["keys", "lighting"]);
    expect(draftGroups(reduce(back, { type: "batchDiscard" }))).toEqual([]);
  });

  it("shows a deleted layer as one change, with the keys of the layers that moved down, discarded whole", () => {
    const meta = (...names: Array<string | null>) => names.map((name) => ({ occupied: name !== null, name: name ?? "" }));
    const three = [[A, A], [B, B], [A, B]] as KeyAction[][];
    const deleted = testState({
      bundle: { caps: { num_layers: 3, num_cols: 2 } },
      state: {
        want: {
          layers: [[A, A], [A, B], ["No", "No"]] as KeyAction[][],
          metadata: meta("Base", "Games", null),
        },
        base: { layers: three, metadata: meta("Base", "Lower", "Games") },
      },
    });
    const groups = draftGroups(deleted);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ area: "layers", structure: { deleted: ["Lower"], moved: 1 }, folded: [{ area: "keys", layer: 1 }, { area: "keys", layer: 2 }] });
    const back = reduce(deleted, { type: "wantSet", values: discardValues(deleted, groups[0]) });
    expect(draftGroups(back)).toEqual([]);
  });

  it("is kept as each item with what it was based on, and read back", () => {
    const kept = draftSnapshot(state({ ...keys, scenes: [scene(1, 4)] }))!;
    expect(kept.size).toBe(4);
    expect(kept.changes[0]).toEqual({ item: { kind: "key", layer: 0, offset: 0 }, before: "No", after: A });
    expect(parseStoredDraft(JSON.stringify(kept))).toEqual(kept);
    expect(parseStoredDraft("not json")).toBeNull();
    expect(parseStoredDraft("")).toBeNull();
  });

  it("is put back on top of what the keyboard has now, based on what it was based on", () => {
    const kept = draftSnapshot(state({ ...keys, scenes: [scene(1, 4)] }))!;
    // Meanwhile the keyboard got B on layer 1's first key.
    const now = state({ layers: [["No", "No"], [B, "No"]] });
    const restored = reduce({ ...now, base: { ...now.base, layers: [["No", "No"], [B, "No"]] } }, { type: "draftRestore", patch: keptPatch(kept, now.base, 2) });
    expect(restored.want.layers).toEqual(keys.layers);
    expect(lightingDraftFor(restored, 1)).toEqual({ 4: cell(4) });
    // What it was based on is kept beside the base, so Send's three-way check
    // sees B as a change made on the keyboard, and Discard lands on B.
    expect(draftSnapshot(restored)!.changes).toContainEqual({ item: { kind: "key", layer: 1, offset: 0 }, before: "No", after: A });
    expect(draftSize(draftGroups(restored))).toBe(4);
    expect(reduce(restored, { type: "batchDiscard" }).want.layers).toEqual([["No", "No"], [B, "No"]]);
  });

  it("converts a draft kept in the shape before ADR 0018 once, when read", () => {
    const old = {
      keys: [{ layer: 1, row: 0, col: 1, action: A, before: "No" }],
      slots: [],
      encoders: [],
      lighting: { 1: [cell(4)] },
      rules: null,
      size: 2,
    };
    const kept = parseStoredDraft(JSON.stringify(old))!;
    const now = state();
    const restored = reduce(now, { type: "draftRestore", patch: keptPatch(kept, now.base, 2) });
    expect(restored.want.layers[1][1]).toEqual(A);
    expect(lightingDraftFor(restored, 1)).toEqual({ 4: cell(4) });
    expect(draftOf(restored).changes.map((change) => change.item)).toEqual([
      { kind: "key", layer: 1, offset: 1 },
      { kind: "lighting", layer: 1 },
    ]);
  });
});

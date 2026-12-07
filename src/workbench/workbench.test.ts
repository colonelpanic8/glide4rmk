// Reducer coverage: layer lighting drafts against their stored cells, the
// try-out lights against the overlay the keyboard holds, and the rest below.

import { describe, expect, it, vi } from "vitest";
import type {
  EncoderAction,
  KeyAction,
  LightingAdvancedConditionalSceneCell,
  LightingEffect,
  LightingExtensionParam,
  LightingSceneCell,
  LightingState,
  ModifierCombination,
  PointingConfig,
} from "../vendor/rynk-wasm/rynk_wasm";
import type { RynkSession } from "../session/types";
import { conditionalTablesEqual, stagedBetween } from "../model/lighting/compare";
import { lightingBaseFor, lightingDraftFor } from "./lighting-drafts";
import { canTravel, draftEditCount, pointingDraftDirty } from "./draft/selectors";
import { normalizePointingConfig } from "../model/pointing";
import { draftOf, keptWant } from "./draft/base";
import { testState, type DeepPartial } from "../test/state";
import { writePlan } from "../sync";
import { makeIo } from "./io";
import { makeWorkbenchReducer } from "./reducer";
import { type WorkbenchAction, type WorkbenchState } from "../model/workbench-state";
import { busyOf } from "../model/busy-state";
import { deviceOf } from "../model/device-state";
import { extensionParamsOf } from "../model/wanted";

const reducer = makeWorkbenchReducer(2);

function solid(r: number): LightingEffect {
  return { Solid: { color: { r, g: 0, b: 0 } } };
}

const LIGHTING: LightingState = {
  revision: 1,
  output_enabled: true,
  output_brightness: 200,
  background: { enabled: false, hue: 0, saturation: 0, value: 0, speed: 0, mode: "Solid" },
  overlay_len: 0,
};

/** A workbench whose keyboard holds what it shows, unless `over.base` says otherwise. */
function baseState({ want, ...over }: DeepPartial<WorkbenchState> = {}): WorkbenchState {
  return testState({
    state: {
      want: { layers: [[], []], layerPolicy: "EffectiveOnly", ...want },
      lightingState: LIGHTING,
      compiledScenePolicy: "EffectiveOnly",
      morseHoldTriggerPositionCapacity: null,
      ...over,
    },
  });
}

describe("what you want is stored (ADR 0058)", () => {
  it("an edit sets state.want, and the draft is its difference from the base", () => {
    const state = baseState({ want: { layers: [["No"], ["No"]] } });
    const next = reducer(state, { type: "keyStage", layer: 1, row: 0, col: 0, action: "Transparent" });
    expect(next.want.layers[1][0]).toBe("Transparent");
    expect(next.base.layers[1][0]).toBe("No");
    expect(next.want).toBe(next.want);
    expect(draftOf(next).changes.map(({ item }) => item)).toEqual([{ kind: "key", layer: 1, offset: 0 }]);
  });

  it("keeps only what the keyboard keeps: no part the base lacks, no names where it keeps none", () => {
    const base = baseState().want;
    expect(base.metadata).toEqual([]);
    const want = { ...base, metadata: [{ occupied: true, name: "Base" }], program: [1, 2] };
    expect(keptWant(base, want)).toEqual(base);
    expect(keptWant(base, base)).toBe(base);
  });
});

describe("layer lighting drafts", () => {
  const cell = (led: number, r: number) => ({ led_id: led, effect: solid(r), ttl_ms: undefined });

  it("start as the layer's stored cells and stage only what changes", () => {
    const scenes: LightingSceneCell[] = [
      { layer: 1, led_id: 5, effect: solid(9) },
      { layer: 0, led_id: 2, effect: solid(3) },
    ];
    const s = reducer(baseState({ want: { scenes } }), { type: "paint", cells: [cell(7, 7)], layer: 1 });
    expect(lightingDraftFor(s, 1)).toEqual({ 5: cell(5, 9), 7: cell(7, 7) });
    expect(stagedBetween(lightingDraftFor(s, 1), lightingBaseFor(s, 1))).toEqual(new Set([7]));
    expect(lightingDraftFor(s, 0)).toEqual(lightingBaseFor(s, 0));
  });

  it("go back to what the layer stores on draftReset", () => {
    let s = baseState({ want: { scenes: [{ layer: 0, led_id: 2, effect: solid(3) }] } });
    s = reducer(s, { type: "erase", ledIds: [2], layer: 0 });
    expect(stagedBetween(lightingDraftFor(s, 0), lightingBaseFor(s, 0))).toEqual(new Set([2]));
    s = reducer(s, { type: "draftReset", layer: 0 });
    expect(lightingDraftFor(s, 0)).toEqual({ 2: cell(2, 3) });
  });

  it("follow a new stored table where unchanged and keep their changes elsewhere", () => {
    let s = baseState({ want: { scenes: [{ layer: 0, led_id: 2, effect: solid(3) }] } });
    // Layer 0 touched but unchanged; layer 1 changed.
    s = reducer(s, { type: "paint", cells: [cell(9, 9)], layer: 0 });
    s = reducer(s, { type: "erase", ledIds: [9], layer: 0 });
    s = reducer(s, { type: "paint", cells: [cell(8, 8)], layer: 1 });

    s = reducer(s, { type: "lightingRefresh", state: LIGHTING, overlay: [], scenes: [{ layer: 0, led_id: 4, effect: solid(4) }] });

    expect(lightingDraftFor(s, 0)).toEqual({ 4: cell(4, 4) });
    expect(lightingDraftFor(s, 1)).toEqual({ 8: cell(8, 8) });
  });
});

describe("try-out lights", () => {
  const lit = (led: number, r: number, ttl?: number) => ({ led_id: led, effect: solid(r), ttl_ms: ttl });

  it("change only the try-out lights: never the draft, what you want or the history", () => {
    const before = baseState({ applied: { 1: lit(1, 1) }, tryOut: { 1: lit(1, 1) } });
    const s = reducer(before, { type: "tryOutSet", cells: [lit(2, 2, 5000)], erase: [1] });
    expect(s.tryOut).toEqual({ 2: lit(2, 2, 5000) });
    expect(s.applied).toBe(before.applied);
    expect(s.want).toEqual(before.want);
    expect(draftEditCount(s)).toBe(0);
    expect(s.history).toBe(before.history);
  });

  it("follow the keyboard while nothing waits to be sent, whatever time a light has left", () => {
    let s = baseState({ applied: { 1: lit(1, 1, 5000) }, tryOut: { 1: lit(1, 1, 5000) } });
    s = reducer(s, { type: "lightingRefresh", state: LIGHTING, overlay: [lit(1, 1, 3200)] });
    expect(s.tryOut).toEqual({ 1: lit(1, 1, 3200) });
    // The light ran out on the keyboard.
    s = reducer(s, { type: "lightingRefresh", state: LIGHTING, overlay: [] });
    expect(s.tryOut).toEqual({});
  });

  it("keep a change still waiting to be sent through a read of the keyboard", () => {
    let s = baseState();
    s = reducer(s, { type: "tryOutSet", cells: [lit(2, 2)], erase: [] });
    s = reducer(s, { type: "lightingRefresh", state: LIGHTING, overlay: [] });
    expect(s.tryOut).toEqual({ 2: lit(2, 2) });
    s = reducer(s, { type: "tryOutSent", state: LIGHTING, cells: [lit(2, 2)] });
    expect(s.applied).toEqual(s.tryOut);
    s = reducer(s, { type: "tryOutCleared", state: LIGHTING });
    expect(s.applied).toEqual({});
    expect(s.tryOut).toEqual({});
  });
});

describe("conditional rule tables", () => {
  function rule(ledId: number, r: number): LightingAdvancedConditionalSceneCell {
    return {
      cell: {
        conditions: { layer: undefined, battery: undefined, output_mode: undefined },
        led_id: ledId,
        effect: solid(r),
      },
      connection: undefined,
      effects: undefined,
      layers: undefined,
      indicators: undefined,
    };
  }

  it("treats a reordered table as a difference", () => {
    const a = rule(1, 1);
    const b = rule(2, 2);
    // Rules compose in table order and a later one wins a shared slot, so a
    // permutation changes what the board renders and must count as dirty.
    expect(conditionalTablesEqual([a, b], [a, b])).toBe(true);
    expect(conditionalTablesEqual([a, b], [b, a])).toBe(false);
    expect(conditionalTablesEqual([a, b], [a])).toBe(false);
    expect(conditionalTablesEqual([], [])).toBe(true);
  });

  it("compares cells by value, not identity", () => {
    expect(conditionalTablesEqual([rule(1, 1)], [rule(1, 1)])).toBe(true);
    expect(conditionalTablesEqual([rule(1, 1)], [rule(1, 2)])).toBe(false);
  });

  it("lightingRefresh re-syncs a clean rule draft but keeps a dirty one", () => {
    const stored = [rule(1, 1)];
    const pushed = [rule(4, 4)];

    // Clean draft (matches what is on the device) follows the push.
    const clean = reducer(
      baseState({ want: { runtimeConditionalScenes: stored } }),
      { type: "lightingRefresh", state: LIGHTING, overlay: [], runtimeConditional: pushed },
    );
    expect(clean.base.runtimeConditionalScenes).toEqual(pushed);
    expect(clean.want.runtimeConditionalScenes).toEqual(pushed);

    // Staged edits survive: the device's table advances, and the table they
    // were made from is kept, so Send can ask before it overwrites the push.
    const staged = [rule(1, 1), rule(9, 9)];
    const dirty = reducer(
      baseState({ base: { runtimeConditionalScenes: stored }, want: { runtimeConditionalScenes: staged } }),
      { type: "lightingRefresh", state: LIGHTING, overlay: [], runtimeConditional: pushed },
    );
    expect(dirty.base.runtimeConditionalScenes).toEqual(pushed);
    expect(dirty.basedOn).toEqual([{ item: { kind: "rules" }, value: stored }]);
    expect(dirty.want.runtimeConditionalScenes).toEqual(staged);
  });

  it("leaves both tables alone when the push carries no conditional data", () => {
    const stored = [rule(1, 1)];
    const next = reducer(
      baseState({ want: { runtimeConditionalScenes: stored } }),
      { type: "lightingRefresh", state: LIGHTING, overlay: [] },
    );
    expect(next.base.runtimeConditionalScenes).toEqual(stored);
    expect(next.want.runtimeConditionalScenes).toEqual(stored);
  });
});

describe("layer-state snapshots", () => {
  it("replaces the active set and derives the highest-precedence layer", () => {
    const next = reducer(baseState(), {
      type: "topicLayers",
      defaultLayer: 1,
      activeLayers: [1, 2, 4],
      complete: true,
    });
    expect(next.want.defaultLayer).toBe(1);
    expect(deviceOf(next).activeLayers).toEqual([1, 2, 4]);
    expect(deviceOf(next).currentLayer).toBe(4);
    expect(deviceOf(next).layerStateComplete).toBe(true);
  });
});

describe("extension parameters", () => {
  const params: LightingExtensionParam[] = [
    { name: "Density", min: 1, max: 32, default: 8, value: 12 },
  ];

  it("records a loaded list against the effect it describes", () => {
    const next = reducer(baseState(), { type: "extensionParamsLoaded", effect: 6, items: params });
    expect(extensionParamsOf(next)).toEqual({ 6: params });
  });

  it("keeps every effect's list, so base and overlay parameters coexist", () => {
    const overlayParams: LightingExtensionParam[] = [
      { name: "Width", min: 0, max: 10, default: 3, value: 4 },
    ];
    const next = reducer(
      reducer(baseState(), { type: "extensionParamsLoaded", effect: 6, items: params }),
      { type: "extensionParamsLoaded", effect: 2, items: overlayParams },
    );
    expect(extensionParamsOf(next)).toEqual({ 6: params, 2: overlayParams });
  });

  /** A session stub with just the extension surface the io facade touches. */
  function ioWith(lighting: Partial<RynkSession["lighting"]>, state = baseState()) {
    const actions: WorkbenchAction[] = [];
    const session = { lighting } as unknown as RynkSession;
    const io = makeIo(session, () => state, (act) => actions.push(act), { cols: 2, onDisconnect: () => {} });
    return { io, actions };
  }

  it("loads a parameter list into state", async () => {
    const { io, actions } = ioWith({ extensionParams: async () => params });
    io.loadExtensionParams(6);
    await vi.waitFor(() => expect(actions).toHaveLength(1));
    expect(actions[0]).toEqual({ type: "extensionParamsLoaded", effect: 6, items: params });
  });

  it("records an empty list when the firmware lacks the parameter surface", async () => {
    const { io, actions } = ioWith({
      extensionParams: async () => {
        throw new Error("UnknownCmd: GetLightingExtensionParams");
      },
    });
    io.loadExtensionParams(6);
    await vi.waitFor(() => expect(actions).toHaveLength(1));
    // Feature detection is silent: no lightingError, just "no parameters".
    expect(actions[0]).toEqual({ type: "extensionParamsLoaded", effect: 6, items: [] });
  });

});

describe("modifier-state snapshots", () => {
  it("replaces the resolved HID modifier state from a topic", () => {
    const modifiers: ModifierCombination = {
      left_ctrl: false,
      left_shift: true,
      left_alt: false,
      left_gui: false,
      right_ctrl: false,
      right_shift: false,
      right_alt: false,
      right_gui: false,
    };
    const next = reducer(baseState(), { type: "topicModifier", modifiers });
    expect(deviceOf(next).modifierState).toEqual(modifiers);
  });
});

describe("pointing configuration state", () => {
  const pointing = (revision: number, multiplier = 1): PointingConfig => ({
    revision,
    device_count: 1,
    devices: [
      {
        device_id: 0,
        mode: {
          Cursor: { multiplier_x: multiplier, multiplier_y: 1, divisor_x: 1, divisor_y: 1, invert_x: false, invert_y: false },
        },
      },
    ],
    override_count: 0,
    overrides: [],
  });

  it("stages and discards a pointing document without touching the applied copy", () => {
    const applied = pointing(4);
    const staged = pointing(4, 3);
    let state = baseState({ want: { pointing: applied } });
    state = reducer(state, { type: "pointingDraftSet", config: staged });
    expect(pointingDraftDirty(state)).toBe(true);
    expect(state.base.pointing?.devices[0].mode).toEqual(pointing(4).devices[0].mode);

    state = reducer(state, { type: "pointingDraftReset" });
    expect(pointingDraftDirty(state)).toBe(false);
    expect(busyOf(state).pointingError).toBeNull();
  });

  it("writes pointing with the keyboard's current revision, whatever the draft was based on", async () => {
    const set = vi.fn(async (config: PointingConfig) => ({ ...config, revision: 8 }));
    const session = { pointing: { set, get: vi.fn(async () => pointing(7)) } } as unknown as RynkSession;
    await writePlan(session, [{ kind: "pointing", value: normalizePointingConfig(pointing(2, 5)) }]);
    expect(set).toHaveBeenCalledOnce();
    expect(set.mock.calls[0][0]).toMatchObject({ revision: 7, device_count: 1 });
    expect(set.mock.calls[0][0].devices).toHaveLength(4);
  });

  it("keeps staged pointing in the draft until the keyboard copy is reloaded", async () => {
    let state = baseState({ base: { pointing: pointing(2) }, want: { pointing: pointing(2, 9) }, batchMode: true });
    expect(draftOf(state).changes.map(({ item }) => item.kind)).toEqual(["pointing"]);
    const session = { pointing: { get: vi.fn(async () => pointing(3, 4)) } } as unknown as RynkSession;
    const dispatch = (action: WorkbenchAction) => {
      state = reducer(state, action);
    };
    const io = makeIo(session, () => state, dispatch, { cols: 2, onDisconnect: () => {} });
    await expect(io.reloadPointingConfig()).resolves.toEqual({ ok: true });
    expect(state.base.pointing?.revision).toBe(3);
    expect(pointingDraftDirty(state)).toBe(false);
    expect(draftOf(state).changes).toEqual([]);
  });

  it("recovers a config the connect-time read failed to fetch", async () => {
    let state = baseState({
      busy: { pointingError: "io error: Other" },
    });
    const session = {
      pointing: { get: vi.fn(async () => pointing(4)) },
    } as unknown as RynkSession;
    const dispatch = (action: WorkbenchAction) => {
      state = reducer(state, action);
    };
    const io = makeIo(session, () => state, dispatch, { cols: 2, onDisconnect: () => {} });

    await expect(io.reloadPointingConfig()).resolves.toEqual({ ok: true });
    expect(state.base.pointing?.revision).toBe(4);
    expect(state.want.pointing).not.toBeNull();
    expect(busyOf(state).pointingError).toBeNull();
  });
});

describe("layer management state", () => {
  it("keeps the selected logical layer selected after a reorder", () => {
    const state = baseState({
      want: {
        metadata: [
        { occupied: true, name: "Base" },
        { occupied: true, name: "Nav" },
      ],
      },
      uiLayer: 1,
    });
    const next = reducer(state, { type: "commit", image: state.want, layerOrder: [1, 0] });
    expect(next.uiLayer).toBe(0);
  });
});

describe("batch mode", () => {
  const key = (name: "A" | "B" | "C"): KeyAction => ({ Single: { Key: { Hid: name } } });
  const enc = (name: "A" | "B"): EncoderAction => ({
    clockwise: key(name),
    counter_clockwise: "No",
  });

  it("stages key edits locally with last-write-wins over one device baseline", () => {
    let s = baseState({ want: { layers: [["No", "No"], []] }, batchMode: true });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 0, action: key("A") });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 0, action: key("B") });

    expect(s.want.layers[0][0]).toEqual(key("B"));
    expect(draftOf(s).changes).toEqual([{ item: { kind: "key", layer: 0, offset: 0 }, before: "No", after: key("B") }]);
    expect(draftEditCount(s)).toBe(1);
  });

  it("unstages a key edited back to what the device holds", () => {
    let s = baseState({ want: { layers: [[key("A"), "No"], []] }, batchMode: true });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 0, action: key("B") });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 0, action: key("A") });

    expect(draftEditCount(s)).toBe(0);
    expect(s.want.layers[0][0]).toEqual(key("A"));
  });

  it("discard restores staged keys and encoders to their device values", () => {
    const read: EncoderAction[] = [];
    read[1] = enc("A");
    let s = baseState({ want: { layers: [[key("A"), "No"], []], encoders: [read, []] }, batchMode: true });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 0, action: key("B") });
    s = reducer(s, { type: "encoderStage", layer: 0, id: 1, action: enc("B") });
    // An encoder never read before staging has no baseline to restore.
    s = reducer(s, { type: "encoderStage", layer: 0, id: 2, action: enc("B") });
    expect(draftEditCount(s)).toBe(3);

    s = reducer(s, { type: "batchDiscard" });

    expect(draftEditCount(s)).toBe(0);
    expect(s.want.layers[0][0]).toEqual(key("A"));
    expect(s.want.encoders[0][1]).toEqual(enc("A"));
    expect(s.want.encoders[0][2]).toBeUndefined();
  });

  it("refuses to leave batch mode while edits are staged", () => {
    let s = baseState({ want: { layers: [["No", "No"], []] }, batchMode: true });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 0, action: key("A") });

    expect(reducer(s, { type: "batchMode", enabled: false }).batchMode).toBe(true);

    s = reducer(s, { type: "batchDiscard" });
    expect(reducer(s, { type: "batchMode", enabled: false }).batchMode).toBe(false);
  });

  it("lets undo travel through drafted edits, but not while the draft is being sent", () => {
    let s = baseState({ want: { layers: [["No", "No"], []] }, batchMode: true });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 1, action: key("B") });
    expect(canTravel(s, "undo")).toBe(true);
    expect(canTravel(reducer(s, { type: "batchApplyStart" }), "undo")).toBe(false);
  });

  it("does not let undo travel while a layer operation runs", () => {
    let s = baseState({ want: { layers: [["No", "No"], []] }, batchMode: true });
    s = reducer(s, { type: "keyStage", layer: 0, row: 0, col: 1, action: key("B") });
    const running = reducer(s, { type: "layerOperationStart" });
    expect(canTravel(running, "undo")).toBe(false);
    expect(canTravel(reducer(running, { type: "layerOperationDone" }), "undo")).toBe(true);
  });
});

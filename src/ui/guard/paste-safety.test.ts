// A paste never leaves a broken layout, with Guard as the app wires it: text
// crafted or mangled on the clipboard is refused whole, keys that name a layer
// or slot the keyboard does not have are stopped, every behavior of a real
// layout is still accepted, and in Live what reaches the keyboard reads back
// as what was pasted.

import { describe, expect, it } from "vitest";
import type { KeyAction } from "../../vendor/rynk-wasm/rynk_wasm";
import { behaviorFits, serializeKeyAction, serializeKeyClip, type KeyClip } from "../../model/clip";
import { BEHAVIOR_KINDS } from "../../model/behavior-labels";
import { copyKeys, slotsOf } from "../../operations";
import { glove80Board } from "../../session/mock/glove80";
import { readImage } from "../../sync";
import { withTestWorkbench, type TestBoard } from "../../test/harness";
import { withTailorKey } from "../../test/tailorkey";
import { guardJudge } from "./guardIo";
import { wantOf } from "../../workbench/draft/want";

const COLS = 14;
const guarded = { io: (bundle: Parameters<typeof guardJudge>[0]) => ({ judge: guardJudge(bundle) }) };
const tapA = { Key: { Hid: "A" } };
const clip = (behaviors: unknown[], action: unknown = { Morse: 0 }) =>
  JSON.stringify({ kind: "rynkbench/keys", version: 2, board: "glove80", keys: [{ place: { row: 0, col: 0 }, action }], behaviors });

async function tailorKeyClip(): Promise<KeyClip> {
  let copied: KeyClip | null = null;
  await withTailorKey(async (_io, state) => {
    const keys = [1, 2, 3, 4].map((col) => ({ row: 3, col }));
    copied = copyKeys(wantOf(state()), { board: "glove80", cols: COLS, labels: state().labels }, 0, keys);
  });
  return copied!;
}

describe("a paste cannot break the layout", () => {
  for (const mode of ["draft", "live"] as const) {
    it(`refuses keys naming a layer or slot the keyboard does not have, in ${mode}`, async () => {
      await withTestWorkbench({ fixture: "plain" } as TestBoard, { mode, ...guarded }, async ({ io, state }) => {
        const before = wantOf(state());
        const actions = [
          { Morse: 99 },
          { Single: { TriggerMacro: 99 } },
          { Single: { LayerOn: 30 } },
          { TapHold: [tapA, "No", 40] },
        ];
        for (const action of actions) {
          const result = await io.apply("paste_keys", { layer: 0, row: 0, col: 0, text: serializeKeyAction(action as KeyAction) });
          expect(result, JSON.stringify(action)).toMatchObject({ ok: false, guarded: true });
        }
        expect(wantOf(state())).toEqual(before);
      });
    });
  }

  it("refuses a clip whose behaviors are not whole, before anything changes", async () => {
    await withTestWorkbench({ fixture: "plain" } as TestBoard, { mode: "draft", ...guarded }, async ({ io, state }) => {
      const before = wantOf(state());
      const broken = [
        [{ kind: "morse", slot: 0, value: { profile: {}, actions: [[1, { Key: { Hid: "NotAKey" } }]] } }],
        [{ kind: "morse", slot: 0, value: { profile: { hold_timeout_ms: -5 }, actions: [[1, tapA]] } }],
        [{ kind: "morse", slot: 0, value: { profile: {}, actions: [[0, tapA]] } }],
        [{ kind: "macros", slot: 0, value: [{ Tap: { LayerOn: "x" } }] }],
        [{ kind: "macros", slot: 0, value: [{ Delay: 70000 }] }],
        [{ kind: "profiles", slot: 0, value: { mode: "Sometimes" } }],
        [{ kind: "profiles", slot: 0, value: { extra: true } }],
      ];
      for (const behaviors of broken) {
        expect(await io.apply("paste_keys", { layer: 0, row: 0, col: 0, text: clip(behaviors) }), JSON.stringify(behaviors)).toMatchObject({ ok: false });
      }
      expect(wantOf(state())).toEqual(before);
    });
  });

  it("still takes every behavior a real layout holds", async () => {
    await withTailorKey(async (_io, state) => {
      const image = wantOf(state());
      for (const kind of BEHAVIOR_KINDS) {
        for (const value of slotsOf(image, kind) ?? []) if (value) expect(behaviorFits(kind, value), kind).toBe(true);
      }
    });
  });

  it("in Live, what the keyboard holds after a paste with copied profiles reads back as what was pasted", async () => {
    const text = serializeKeyClip(await tailorKeyClip());
    await withTestWorkbench(glove80Board, { mode: "live", ...guarded }, async ({ io, state, session }) => {
      expect(await io.apply("paste_keys", { layer: 0, row: 3, col: 1, text })).toEqual({ ok: true });
      const want = wantOf(state());
      const read = await readImage(session, {
        scenesSupported: false,
        conditionalScenesSupported: false,
        pointingSupported: false,
        lightingOutputSupported: false,
        morseProfiles: true,
        holdTriggerPositions: true,
      });
      expect(read.layers).toEqual(want.layers);
      expect(read.morseProfiles).toEqual(want.morseProfiles);
      expect(read.morseProfiles?.filter(Boolean)).toHaveLength(4);
    });
  });
});

// paste_key_style: only the copied keys' lights (scene cells) land, as the
// keys would; what the keys do stays, and a copied key without a light takes
// the light off the key it lands on.

import { describe, expect, it } from "vitest";
import type { KeyboardImage } from "../sync/image";
import type { LightingEffect } from "../vendor/rynk-wasm/rynk_wasm";
import { noLabels } from "../model/behavior-labels";
import { serializeKeyClip } from "../model/clip";
import { key, layout, row } from "../test/image";
import { copyKeys, runOperation, type KeyLed, type OperationFacts } from ".";

const facts = (sceneCapacity: number | null = 16): OperationFacts => ({
  board: null,
  bleProfiles: 0,
  cols: 3,
  sceneCapacity,
  ruleCapacity: null,
  activeLayers: [],
  compiledScenes: [],
  compiledRules: [],
  ledNodes: {},
  labels: noLabels(),
  macroSpace: null,
  holdTriggerCapacity: null,
});

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const blue: LightingEffect = { Solid: { color: { r: 0, g: 0, b: 200 } } };
/** Every key of the two rows of three has an LED, numbered along the rows. */
const LEDS: KeyLed[] = [0, 1].flatMap((r) => [0, 1, 2].map((c) => ({ row: r, col: c, led: r * 3 + c })));

/** Base lights A red and B nothing; Nav's first key is blue. */
function source(): KeyboardImage {
  return layout()
    .layer("Base", row("A B C D E F"))
    .layer("Nav", row("G H I J K L"))
    .with({ scenes: [{ layer: 0, led_id: 0, effect: red }, { layer: 1, led_id: 0, effect: blue }, { layer: 1, led_id: 1, effect: blue }] })
    .build();
}

const copied = (image: KeyboardImage, keys: { row: number; col: number }[], leds: KeyLed[] = LEDS) =>
  serializeKeyClip(copyKeys(image, { board: null, cols: 3, labels: noLabels() }, 0, keys, leds));
const pasteStyle = (image: KeyboardImage, text: string, at: { layer: number; row: number; col: number }, with_ = facts()) =>
  runOperation("paste_key_style", image, { ...at, text, leds: LEDS }, with_);
const cellsOn = (image: KeyboardImage, layer: number) => image.scenes.filter((cell) => cell.layer === layer);

describe("pasting a key's style", () => {
  it("gives the keys only the copied lights, and takes a light off where the copied key had none", () => {
    const text = copied(source(), [{ row: 0, col: 0 }, { row: 0, col: 1 }]);
    const result = pasteStyle(source(), text, { layer: 1, row: 0, col: 0 });
    if (!result.ok) throw new Error(result.message);
    expect(cellsOn(result.image, 1)).toEqual([{ layer: 1, led_id: 0, effect: red }]);
    expect(result.image.layers).toEqual(source().layers);
    expect(cellsOn(result.image, 0)).toEqual(cellsOn(source(), 0));
    expect(result.image.layers[1][0]).toEqual(key("G"));
  });

  it("pastes nothing from keys copied without their lights, or on a keyboard without scenes", () => {
    const bare = copied(source(), [{ row: 0, col: 0 }], []);
    expect(pasteStyle(source(), bare, { layer: 1, row: 0, col: 0 })).toEqual({
      ok: false,
      message: "These keys were copied without their lights, so nothing was pasted.",
    });
    const lit = copied(source(), [{ row: 0, col: 0 }]);
    expect(pasteStyle(source(), lit, { layer: 1, row: 0, col: 0 }, facts(null))).toMatchObject({ ok: false, message: expect.stringContaining("cannot store lighting scenes") });
  });

  it("refuses the whole paste when a key would land off the keyboard", () => {
    const text = copied(source(), [{ row: 0, col: 1 }, { row: 0, col: 2 }]);
    expect(pasteStyle(source(), text, { layer: 1, row: 0, col: 2 })).toMatchObject({ ok: false, message: expect.stringContaining("off the keyboard") });
  });

  it("pastes lights from Glove80 onto Go60 keeping shape and lower thumbs, and refuses upper thumbs whole", () => {
    const COLS = 14;
    const gloveLeds: KeyLed[] = [
      { row: 3, col: 1, led: 31 },
      { row: 3, col: 6, led: 3 },
      { row: 0, col: 6, led: 0 },
    ];
    const goLeds: KeyLed[] = [
      { row: 2, col: 1, led: 24 },
      { row: 0, col: 6, led: 0 },
    ];
    const glove = layout()
      .layer("Base", Array.from({ length: 6 * COLS }, () => "No" as const))
      .with({ scenes: [{ layer: 0, led_id: 31, effect: red }, { layer: 0, led_id: 3, effect: blue }] })
      .build();
    const go = layout()
      .layer("Base", Array.from({ length: 5 * COLS }, () => "No" as const))
      .with({ scenes: [] })
      .build();
    const goFacts: OperationFacts = { ...facts(16), board: "go60", cols: COLS };

    const text = serializeKeyClip(
      copyKeys(glove, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [{ row: 3, col: 1 }, { row: 3, col: 6 }], gloveLeds),
    );
    const pasted = runOperation("paste_key_style", go, { layer: 0, row: 2, col: 1, text, leds: goLeds }, goFacts);
    if (!pasted.ok) throw new Error(pasted.message);
    expect(cellsOn(pasted.image, 0)).toEqual([
      { layer: 0, led_id: 24, effect: red },
      { layer: 0, led_id: 0, effect: blue },
    ]);

    const withUpper = serializeKeyClip(
      copyKeys(glove, { board: "glove80", cols: COLS, labels: noLabels() }, 0, [{ row: 3, col: 1 }, { row: 0, col: 6 }], gloveLeds),
    );
    expect(runOperation("paste_key_style", go, { layer: 0, row: 2, col: 1, text: withUpper, leds: goLeds }, goFacts)).toMatchObject({
      ok: false,
      message: expect.stringContaining("no thumb key there"),
    });
  });
});

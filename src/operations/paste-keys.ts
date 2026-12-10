// Paste copied keys (the key clipboard, ADR 0043):
// the top-left copied key lands on the key pasted on, every other keeps its
// row and column distance to it, and the behaviors the keys use come along,
// reused or copied (ADR 0043). All or nothing, as one change. Paste style
// lands the keys the same way but gives each only the copied key's light
// (its scene cell, or none), leaving what the keys do. Pure.

import type { LightingSceneCell } from "../vendor/rynk-wasm/rynk_wasm";
import { mapKeyActionSlots } from "../domain";
import { canTransferBetween, transferPosition } from "../model/boards/transfer";
import { parseKeyClip, type KeyClip } from "../model/clip";
import { carried } from "./clip-behaviors";
import { boardGrid, clipFits, clipLanding, landingMessage, type KeyLed } from "./clipboard";
import { withLighting } from "./lighting";
import { withKeys } from "./keys";
import { failed, type Operation } from "./types";

/** Behaviors prepared for `board`: on the same board, hold-trigger positions
 *  stay; between two mapped boards they translate through the board map; on an
 *  unmapped board they are not carried. */
function preparedBehaviors(clip: KeyClip, board: string | null): { behaviors: KeyClip["behaviors"]; positions: boolean } {
  if (clip.board === board) return { behaviors: clip.behaviors, positions: true };
  if (!canTransferBetween(clip.board, board)) return { behaviors: clip.behaviors, positions: false };
  const behaviors = clip.behaviors.map((item) =>
    item.kind === "profiles" && item.positions
      ? {
          ...item,
          positions: item.positions.flatMap((pos) => {
            const dest = transferPosition(clip.board, board, pos);
            return dest ? [dest] : [];
          }),
        }
      : item,
  );
  return { behaviors, positions: true };
}

export const pasteKeys: Operation<{ layer: number; row: number; col: number; text: string }> = {
  name: "paste_keys",
  description:
    "Pastes copied keys with the top-left one on the given key and the others keeping their row and column distance, with the behaviors they use; nothing when a key would land off the keyboard or the behaviors do not fit.",
  inputs: [
    { name: "layer", kind: "integer", min: 0, description: "The layer pasted on." },
    { name: "row", kind: "integer", min: 0, description: "The matrix row of the key the top-left copied key lands on." },
    { name: "col", kind: "integer", min: 0, description: "Its matrix column." },
    { name: "text", kind: "string", description: "Keys as Copy writes them." },
  ],
  run(image, { layer, row, col, text }, facts) {
    const clip = parseKeyClip(text);
    if (!clip) return failed("The clipboard does not contain GLIDE4RMK keys.");
    if (!image.layers[layer]) return failed(`Layer ${layer} does not exist`);
    if (!clipFits(clip, facts.board)) return failed("These keys were copied on another keyboard, so nothing was pasted. Copy them on this keyboard.");
    const landed = clipLanding(clip, boardGrid(facts.board, image, facts.cols), { row, col }, facts.board);
    if (!landed.ok) return failed(landingMessage(landed));
    const { behaviors, positions } = preparedBehaviors(clip, facts.board);
    const carry = carried(image, facts, behaviors, positions);
    if (typeof carry === "string") return failed(`Nothing was pasted: ${carry}.`);
    const keys = landed.keys.map((at, i) => ({ layer, ...at, action: mapKeyActionSlots(clip.keys[i].action, carry.change) }));
    const next = withKeys(carry.image, facts.cols, keys);
    return typeof next === "string" ? failed(next) : { ok: true, image: next, labels: carry.labels };
  },
};

export const pasteKeyStyle: Operation<{ layer: number; row: number; col: number; text: string; leds: readonly KeyLed[] }> = {
  name: "paste_key_style",
  description:
    "Pastes only the copied keys' lights (scene cells), landing as paste_keys does: each key gets its copied key's light, or none when that key had none; what the keys do stays.",
  inputs: [
    { name: "layer", kind: "integer", min: 0, description: "The layer pasted on." },
    { name: "row", kind: "integer", min: 0, description: "The matrix row of the key the top-left copied key lands on." },
    { name: "col", kind: "integer", min: 0, description: "Its matrix column." },
    { name: "text", kind: "string", description: "Keys as Copy writes them, with their lights." },
    { name: "leds", kind: "value", list: true, description: "{ row, col, led } for each key of the keyboard that has an LED." },
  ],
  run(image, { layer, row, col, text, leds }, facts) {
    const clip = parseKeyClip(text);
    if (!clip) return failed("The clipboard does not contain GLIDE4RMK keys.");
    if (!image.layers[layer]) return failed(`Layer ${layer} does not exist`);
    if (facts.sceneCapacity === null) return failed("This keyboard cannot store lighting scenes, so nothing was pasted.");
    if (!clip.keys.some((key) => key.light !== undefined)) return failed("These keys were copied without their lights, so nothing was pasted.");
    if (!clipFits(clip, facts.board)) return failed("These keys were copied on another keyboard, so nothing was pasted. Copy them on this keyboard.");
    const landed = clipLanding(clip, boardGrid(facts.board, image, facts.cols), { row, col }, facts.board);
    if (!landed.ok) return failed(landingMessage(landed));
    const given = landed.keys.flatMap((at, i) => {
      const light = clip.keys[i].light;
      const led = leds.find((each) => each.row === at.row && each.col === at.col)?.led;
      return light === undefined || led === undefined ? [] : [{ led, light }];
    });
    if (given.length === 0) return failed("None of these keys has a light here, so nothing was pasted.");
    const touched = new Set(given.map((each) => each.led));
    const kept = image.scenes.filter((cell) => cell.layer !== layer || !touched.has(cell.led_id));
    const painted = given.flatMap(({ led, light }): LightingSceneCell[] => (light ? [{ layer, led_id: led, effect: light }] : []));
    return withLighting(image, facts, { scenes: [...kept, ...painted] });
  },
};

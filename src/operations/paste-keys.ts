// Paste copied keys (the key clipboard, `docs/details-and-clipboard-plan.md`):
// the top-left copied key lands on the key pasted on, every other keeps its
// row and column distance to it, and the behaviors the keys use come along,
// reused or copied (ADR 0043). All or nothing, as one change. Pure.

import { mapKeyActionSlots } from "../domain";
import { parseKeyClip } from "../model/clip";
import { carried } from "./clip-behaviors";
import { boardGrid, clipFits, clipLanding, landingMessage } from "./clipboard";
import { withKeys } from "./keys";
import { failed, type Operation } from "./types";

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
    const landed = clipLanding(clip, boardGrid(facts.board, image, facts.cols), { row, col });
    if (!landed.ok) return failed(landingMessage(landed));
    const carry = carried(image, facts, clip.behaviors, clip.board === facts.board);
    if (typeof carry === "string") return failed(`Nothing was pasted: ${carry}.`);
    const keys = landed.keys.map((at, i) => ({ layer, ...at, action: mapKeyActionSlots(clip.keys[i].action, carry.change) }));
    const next = withKeys(carry.image, facts.cols, keys);
    return typeof next === "string" ? failed(next) : { ok: true, image: next, labels: carry.labels };
  },
};

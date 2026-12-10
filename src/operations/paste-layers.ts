// Paste copied layers (the Magic Clipboard, ADR 0046): each becomes a new
// layer after the last one, under its name or the first free "Name 2", with
// its keys, encoders, own lights and wake bit, and the combos only on the
// copied layers. Behaviors they use come along, reused or copied (ADR 0043);
// references to a copied layer point at its copy, others at the layer here
// with the same name; a key naming a layer this keyboard lacks is emptied. A
// combo already here just gains the new layer; one whose keys already do
// something else there is skipped. All or nothing, as one change. Pure.

import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import type { SlotChange } from "../domain";
import type { BehaviorLabels } from "../model/behavior-labels";
import { withPastedName } from "./combos";
import { clipObject } from "../model/clip";
import { LAYERS_CLIP_KIND, layerClipOf, type ClipLayer, type LayerClip } from "../model/clip-groups";
import { comboIsEmpty, comboMask, comboShape, comboTwins, comboWithMask, EVERY_LAYER } from "../model/combos";
import type { KeyboardImage } from "../sync/image";
import { carried } from "./clip-behaviors";
import { clipComboName, layerMover, pastedAction, pastedCombo } from "./clip-layers";
import { boardMismatch, plural } from "./clip-words";
import { failed, type Operation, type OperationFacts, type OperationResult } from "./types";
import { needsRoom, overBudgetReason, sceneBudget } from "../model/lighting/scene-budget";

const NAME_BYTES = 32;
const bytes = (text: string) => new TextEncoder().encode(text).length;

/** The name itself when it is free, else the first free "Name 2", "Name 3" …, cut to fit. */
export function freeLayerName(name: string, taken: ReadonlySet<string>): string {
  const base = name.trim() || "Layer";
  if (!taken.has(base) && bytes(base) <= NAME_BYTES) return base;
  for (let n = 2; ; n += 1) {
    const suffix = ` ${n}`;
    let stem = base;
    while (bytes(stem + suffix) > NAME_BYTES) stem = stem.slice(0, -1);
    if (!taken.has(stem + suffix)) return stem + suffix;
  }
}

interface Pasted {
  image: KeyboardImage;
  emptied: number;
}

/** The image with one copied layer in slot `to`. */
function withLayer(image: KeyboardImage, layer: ClipLayer, to: number, name: string, change: (action: KeyAction) => KeyAction | null): Pasted {
  let emptied = 0;
  const take = (action: KeyAction): KeyAction => {
    const next = change(action);
    if (next === null) emptied += 1;
    return next ?? "No";
  };
  const width = image.layers[to]?.length ?? layer.keys.length;
  const keys = Array.from({ length: width }, (_, i): KeyAction => (i < layer.keys.length ? take(layer.keys[i]) : "Transparent"));
  const encoders = (image.encoders[to] ?? []).map((own, i) => {
    const copied = layer.encoders[i];
    return copied ? { clockwise: take(copied.clockwise), counter_clockwise: take(copied.counter_clockwise) } : own;
  });
  return {
    emptied,
    image: {
      ...image,
      metadata: image.metadata.map((slot, i) => (i === to ? { occupied: true, name } : slot)),
      layers: image.layers.map((cells, i) => (i === to ? keys : cells)),
      encoders: image.encoders.map((cells, i) => (i === to ? encoders : cells)),
      scenes: [...image.scenes, ...layer.lights.map(({ led, effect }) => ({ layer: to, led_id: led, effect }))],
      wakeLayers: layer.wake ? (image.wakeLayers | (1 << to)) >>> 0 : image.wakeLayers,
    },
  };
}

export const pasteLayers: Operation<{ text: string }> = {
  name: "paste_layers",
  description:
    "Adds copied layers after the last one, each under a free name, with the behaviors and the combos they use; references follow by layer name. Nothing when they do not all fit.",
  inputs: [{ name: "text", kind: "string", description: "Layers as Copy writes them." }],
  run(image, { text }, facts) {
    const parsed = clipObject(text);
    const clip = parsed?.kind === LAYERS_CLIP_KIND && parsed.version === 1 ? layerClipOf(parsed) : null;
    if (!clip) return failed("The clipboard holds no layers.");
    const mismatch = boardMismatch(clip.board, facts.board, clip.layers.length === 1 ? "This layer was" : "These layers were");
    if (mismatch) return failed(mismatch);
    if (image.metadata.length === 0) return failed("This keyboard does not store its layers' names, so layers cannot be pasted.");
    const first = image.metadata.findIndex((slot) => !slot.occupied);
    const used = first < 0 ? image.metadata.length : first;
    if (used + clip.layers.length > image.metadata.length) {
      return failed(
        `This keyboard has ${plural(used, "layer")} in use; adding ${clip.layers.length} would go over its ${image.metadata.length}. Delete a layer first, or copy fewer.`,
      );
    }
    const carry = carried(image, facts, clip.behaviors, clip.board === facts.board);
    if (typeof carry === "string") return failed(`Nothing was pasted: ${carry}.`);
    return placed(carry.image, facts, clip, used, carry.change, carry.labels);
  },
};

/** The copied layers in the slots from `used` on, and their combos. */
function placed(start: KeyboardImage, facts: OperationFacts, clip: LayerClip, used: number, slots: SlotChange, labels: BehaviorLabels): OperationResult {
  const moved = new Map(clip.layers.map((layer, i) => [layer.slot, used + i]));
  const layers = layerMover(clip.layerNames, moved, start);
  const taken = new Set(start.metadata.filter((slot) => slot.occupied).map((slot) => slot.name));
  const notes: string[] = [];
  const names: string[] = [];
  let image = start;
  let emptied = 0;
  for (const [i, layer] of clip.layers.entries()) {
    const name = freeLayerName(layer.name, taken);
    taken.add(name);
    names.push(name);
    if (name !== layer.name) notes.push(`${layer.name || "A layer"} was pasted as ${name}.`);
    const done = withLayer(image, layer, used + i, name, (action) => pastedAction(action, slots, layers));
    image = done.image;
    emptied += done.emptied;
  }
  const budget = facts.sceneCapacity === null ? null : sceneBudget(image.scenes, facts.sceneCapacity, facts.sceneStyleCapacity);
  if (budget && needsRoom(sceneBudget(start.scenes, budget.capacity, facts.sceneStyleCapacity), budget)) {
    return failed(`Nothing was pasted: ${overBudgetReason(budget, image.metadata)}`);
  }
  if (emptied > 0) notes.push(`${plural(emptied, "key")} named a layer this keyboard does not have, so ${emptied === 1 ? "it was" : "they were"} emptied.`);

  const combos = [...image.combos];
  let named = labels;
  for (const clipped of clip.combos) {
    const { combo, label } = clipped;
    const pasted = pastedCombo(combo, slots, layers);
    if (!pasted) continue;
    const same = combos.findIndex((own) => !comboIsEmpty(own) && comboMask(own) !== EVERY_LAYER && comboShape(own) === comboShape(pasted));
    if (same >= 0) {
      combos[same] = comboWithMask(combos[same], (comboMask(combos[same]) | comboMask(pasted)) >>> 0);
      continue;
    }
    const free = combos.findIndex(comboIsEmpty);
    if (free < 0) return failed(`Nothing was pasted: there is no free combo slot for ${label || "a combo"}.`);
    combos[free] = pasted;
    if (comboTwins(combos, free).length > 0) {
      combos[free] = start.combos[free];
      notes.push(`Combo ${label} was skipped: its keys already do something else there.`);
    } else named = withPastedName(named, free, clipComboName(clipped));
  }
  return { ok: true, image: { ...image, combos }, labels: named, notes: [`Pasted ${plural(names.length, "layer")} (${names.join(", ")}).`, ...notes] };
}

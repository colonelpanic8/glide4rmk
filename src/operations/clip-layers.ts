// Copying layers and combos for the Magic Clipboard, and where a pasted
// reference to a layer goes. Copy takes a layer's keys, encoders, own lights,
// wake bit and the combos only on the copied layers, with every behavior those
// use; a combo keeps its layers. Both keep the copied keyboard's layer names,
// so a paste points a reference at the copied layer's copy, or at the layer
// here with the same name, or empties the key when there is none. Pure.

import type { ComboDefinition, KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { mapKeyActionLayers, mapKeyActionSlots, type SlotChange } from "../domain";
import { comboTitle, isMadeUpComboTitle, type BehaviorLabels } from "../model/behavior-labels";
import type { ClipCombo, ComboClip, LayerClip } from "../model/clip-groups";
import { comboIsActions, comboIsEmpty, comboMask, comboOutput, comboWithMask, EVERY_LAYER } from "../model/combos";
import type { KeyboardImage } from "../sync/image";
import { usedBehaviors } from "./clip-behaviors";

/** What copying needs to know of the keyboard. */
export interface CopyFacts {
  board: string | null;
  labels: BehaviorLabels;
}

const layerNamesOf = (image: KeyboardImage) => image.metadata.map((slot) => (slot.occupied ? slot.name : ""));

/** Every action a combo holds: what it sends, and the keys it is made of when those are actions. */
export function comboActions(combo: ComboDefinition): KeyAction[] {
  return comboIsActions(combo) ? [comboOutput(combo), ...combo.Actions.actions] : [comboOutput(combo)];
}

/** The combo with each of its actions passed through `change`. */
export function mapComboActions(combo: ComboDefinition, change: (action: KeyAction) => KeyAction): ComboDefinition {
  return comboIsActions(combo)
    ? { Actions: { ...combo.Actions, output: change(combo.Actions.output), actions: combo.Actions.actions.map(change) } }
    : { Positions: { ...combo.Positions, output: change(combo.Positions.output) } };
}

const clipCombo = (image: KeyboardImage, labels: BehaviorLabels, slot: number): ClipCombo => ({ combo: image.combos[slot], label: comboTitle(labels, slot) });

/** The name a pasted combo takes from its clip: none for a made-up title (C3). */
export const clipComboName = ({ label }: ClipCombo): string | undefined => (isMadeUpComboTitle(label) ? undefined : label);

/** The layers at these slots as the clipboard holds them. */
export function copyLayers(image: KeyboardImage, facts: CopyFacts, slots: readonly number[]): LayerClip {
  const copied = new Set(slots);
  const layers = slots.map((slot) => ({
    slot,
    name: image.metadata[slot]?.name ?? "",
    keys: image.layers[slot],
    encoders: image.encoders[slot] ?? [],
    lights: image.scenes.filter((cell) => cell.layer === slot).map((cell) => ({ led: cell.led_id, effect: cell.effect })),
    wake: ((image.wakeLayers >>> slot) & 1) === 1,
  }));
  // A combo comes along when every layer it is on is copied; one on every layer stays.
  const onlyHere = image.combos.flatMap((combo, slot) => {
    const mask = comboMask(combo);
    if (comboIsEmpty(combo) || mask === EVERY_LAYER || mask === 0) return [];
    const on = Array.from({ length: 32 }, (_, layer) => layer).filter((layer) => ((mask >>> layer) & 1) === 1);
    return on.every((layer) => copied.has(layer)) ? [clipCombo(image, facts.labels, slot)] : [];
  });
  const actions = [
    ...layers.flatMap((layer) => [...layer.keys, ...layer.encoders.flatMap((encoder) => [encoder.clockwise, encoder.counter_clockwise])]),
    ...onlyHere.flatMap(({ combo }) => comboActions(combo)),
  ];
  return { board: facts.board, layerNames: layerNamesOf(image), layers, combos: onlyHere, behaviors: usedBehaviors(image, facts.labels, actions) };
}

/** The combos as the clipboard holds them: each group of slots (a combo
 *  stored once per layer) is one combo, on all their layers. */
export function copyCombos(image: KeyboardImage, facts: CopyFacts, groups: readonly (readonly number[])[]): ComboClip {
  const combos = groups.map((slots) => {
    const masks = slots.map((slot) => comboMask(image.combos[slot]));
    const mask = masks.includes(EVERY_LAYER) ? EVERY_LAYER : masks.reduce((all, one) => (all | one) >>> 0, 0);
    return { combo: comboWithMask(image.combos[slots[0]], mask), label: comboTitle(facts.labels, slots[0]) };
  });
  return {
    board: facts.board,
    layerNames: layerNamesOf(image),
    combos,
    behaviors: usedBehaviors(image, facts.labels, combos.flatMap(({ combo }) => comboActions(combo))),
  };
}

/** Where a reference to the copied keyboard's layer goes here: a copied layer
 *  to its copy, another to the layer here with its name (by number when the
 *  copied keyboard named none); null when there is no such layer here. */
export function layerMover(layerNames: readonly string[], moved: ReadonlyMap<number, number>, image: KeyboardImage): (layer: number) => number | null {
  const byName = new Map<string, number>();
  image.metadata.forEach((slot, index) => {
    if (slot.occupied && slot.name && !byName.has(slot.name)) byName.set(slot.name, index);
  });
  const count = image.metadata.length || image.layers.length;
  return (layer) => {
    const copy = moved.get(layer);
    if (copy !== undefined) return copy;
    const name = layerNames[layer];
    if (name) return byName.get(name) ?? null;
    return layer < count ? layer : null;
  };
}

/** A pasted action: its behaviors where they landed, its layers where they go;
 *  null when it names a layer this keyboard does not have. */
export function pastedAction(action: KeyAction, slots: SlotChange, layers: (layer: number) => number | null): KeyAction | null {
  let lost = false;
  const moved = mapKeyActionLayers(mapKeyActionSlots(action, slots), (layer) => {
    const to = layers(layer);
    if (to === null) lost = true;
    return to ?? layer;
  });
  return lost ? null : moved;
}

/** A pasted combo: its actions as `pastedAction` makes them (null when one is
 *  lost) and its layers where they go (null when none is here). */
export function pastedCombo(combo: ComboDefinition, slots: SlotChange, layers: (layer: number) => number | null): ComboDefinition | null {
  const mask = comboMask(combo);
  let lost = false;
  const mapped = mapComboActions(combo, (action) => {
    const next = pastedAction(action, slots, layers);
    if (next === null) lost = true;
    return next ?? action;
  });
  if (lost) return null;
  if (mask === EVERY_LAYER) return mapped;
  let next = 0;
  for (let layer = 0; layer < 32; layer += 1) {
    if (((mask >>> layer) & 1) === 0) continue;
    const to = layers(layer);
    if (to !== null) next = (next | (1 << to)) >>> 0;
  }
  return next === 0 ? null : comboWithMask(mapped, next);
}

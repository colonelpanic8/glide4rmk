// Lighting: a key's light on a layer (its scene cell or its status rules, a
// battery bar over several keys), keys each given their own effect, a layer's
// lights replaced, copied to another or cleared, the rule table replaced, a connection key and a battery bar for Flows to place, and
// the capacity checks every lighting operation shares (MoErgo's Magic layer:
// magic-layer.ts). Pure.

import type { LightingEffect, LightingSceneCell } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyboardImage } from "../sync/image";
import { planLight, type KeyLight } from "../model/lighting/key-light";
import type { Rules } from "../model/lighting/rules";
import { withoutStatusLights, withStatusLight } from "../model/lighting/status-light";
import { connectionKeyAction, replaceBatteryBar, type BatteryBarPreset, type ConnectionKeyPreset } from "../model/lighting/status-presets";
import { needsRoom, oneCellPerKey, overBudgetMessage, sceneBudget } from "../model/lighting/scene-budget";
import { withKeys } from "./keys";
import { failed, reason, type Operation, type OperationFacts, type OperationResult } from "./types";

/** Why a light or a key for this Bluetooth profile (from 0) cannot be: the keyboard has fewer. */
const noProfile = (profile: number, facts: OperationFacts) =>
  facts.bleProfiles === 0
    ? "This keyboard has no Bluetooth."
    : `This keyboard has ${facts.bleProfiles} Bluetooth profile${facts.bleProfiles === 1 ? "" : "s"}: there is no profile ${profile + 1}.`;

/** The image with these scenes and rules, if the keyboard has room for them. */
export function withLighting(
  image: KeyboardImage,
  facts: OperationFacts,
  parts: { scenes?: LightingSceneCell[]; rules?: Rules },
): OperationResult {
  const { scenes, rules } = parts;
  if (scenes && scenes !== image.scenes) {
    if (facts.sceneCapacity === null) return failed("This keyboard cannot store lighting scenes.");
    const budget = sceneBudget(scenes, facts.sceneCapacity, facts.sceneStyleCapacity);
    if (needsRoom(sceneBudget(image.scenes, facts.sceneCapacity, facts.sceneStyleCapacity), budget)) {
      return failed(overBudgetMessage(budget, image.metadata));
    }
  }
  if (rules && rules !== image.runtimeConditionalScenes) {
    if (facts.ruleCapacity === null) return failed("This keyboard has no rule table.");
    if (rules.length > facts.ruleCapacity) {
      return failed(`This layout needs ${rules.length} rules; the keyboard holds ${facts.ruleCapacity}.`);
    }
  }
  return {
    ok: true,
    image: { ...image, scenes: scenes ?? image.scenes, runtimeConditionalScenes: rules ?? image.runtimeConditionalScenes },
  };
}

export const setKeyLight: Operation<{ layer: number; leds: readonly number[]; light: KeyLight }> = {
  name: "set_key_light",
  description: "Gives keys a light on a layer: off, a colour with an effect, the layer below, a status light, or together a battery bar (the keys empty to full).",
  inputs: [
    { name: "layer", kind: "integer", min: 0, description: "The layer the keys light on." },
    { name: "leds", kind: "integer", list: true, min: 0, description: "The keys' LEDs." },
    { name: "light", kind: "value", description: "{ kind: off | below | color | lock | battery | bluetooth | usb | effects | policy | bar, … }." },
  ],
  run(image, { layer, leds, light }, facts) {
    if (!image.layers[layer]) return failed(`Layer ${layer} does not exist`);
    if (light.kind === "bluetooth" && light.profile >= facts.bleProfiles) return failed(noProfile(light.profile, facts));
    let plan;
    try {
      plan = planLight(light, leds, layer, image.runtimeConditionalScenes, (led) => facts.ledNodes[led] ?? 0);
    } catch (error) {
      return failed(reason(error));
    }
    const touched = new Set([...plan.erase, ...plan.paint.map((cell) => cell.led_id)]);
    const kept = image.scenes.filter((cell) => cell.layer !== layer || !touched.has(cell.led_id));
    const painted = oneCellPerKey(plan.paint.map((cell): LightingSceneCell => ({ layer, led_id: cell.led_id, effect: cell.effect })));
    const scenes = kept.length === image.scenes.length && painted.length === 0 ? image.scenes : [...kept, ...painted];
    return withLighting(image, facts, { scenes, rules: plan.rules ?? undefined });
  },
};

export const setKeyEffects: Operation<{ layer: number; cells: ReadonlyArray<{ led: number; effect: LightingEffect }> }> = {
  name: "set_key_effects",
  description: "Gives keys on a layer each its own colour and effect, in place of the light each had there, status lights included.",
  inputs: [
    { name: "layer", kind: "integer", min: 0, description: "The layer the keys light on." },
    { name: "cells", kind: "value", list: true, description: "{ led, effect } for each key." },
  ],
  run(image, { layer, cells }, facts) {
    if (!image.layers[layer]) return failed(`Layer ${layer} does not exist`);
    const leds = new Set(cells.map((cell) => cell.led));
    const kept = image.scenes.filter((cell) => cell.layer !== layer || !leds.has(cell.led_id));
    const painted = oneCellPerKey(cells.map((cell): LightingSceneCell => ({ layer, led_id: cell.led, effect: cell.effect })));
    const rules = [...leds].reduce((table, led) => withStatusLight(table, layer, led, null), image.runtimeConditionalScenes);
    const rulesChanged = rules.length !== image.runtimeConditionalScenes.length;
    return withLighting(image, facts, { scenes: [...kept, ...painted], rules: rulesChanged ? rules : undefined });
  },
};

export const clearLayerLights: Operation<{ layer: number }> = {
  name: "clear_layer_lights",
  description: "Removes every light set per key on a layer, its colours and its status lights: the firmware's own lights and the layers below show again.",
  inputs: [{ name: "layer", kind: "integer", min: 0, description: "The layer to clear." }],
  run(image, { layer }, facts) {
    if (!image.layers[layer]) return failed(`Layer ${layer} does not exist`);
    const scenes = image.scenes.filter((cell) => cell.layer !== layer);
    return withLighting(image, facts, {
      scenes: scenes.length === image.scenes.length ? image.scenes : scenes,
      rules: withoutStatusLights(image.runtimeConditionalScenes, layer),
    });
  },
};

export const clearSceneCells: Operation<{ layers?: readonly number[]; leds?: readonly number[] }> = {
  name: "clear_scene_cells",
  description: "Removes the colours set per key on these layers, every layer when none are given, and only on these keys when some are; status lights stay. The firmware's own lights and the effects show again.",
  inputs: [
    { name: "layers", kind: "integer", list: true, min: 0, optional: true, description: "Only these layers; every layer when left out." },
    { name: "leds", kind: "integer", list: true, min: 0, optional: true, description: "Only these keys' LEDs; every key when left out." },
  ],
  run(image, { layers, leds }, facts) {
    const missing = layers?.find((layer) => !image.layers[layer]);
    if (missing !== undefined) return failed(`Layer ${missing} does not exist`);
    const onLayer = layers === undefined ? () => true : (layer: number) => layers.includes(layer);
    const onKey = leds === undefined ? () => true : (led: number) => leds.includes(led);
    const scenes = image.scenes.filter((cell) => !(onLayer(cell.layer) && onKey(cell.led_id)));
    if (scenes.length === image.scenes.length) return { ok: true, image };
    return withLighting(image, facts, { scenes });
  },
};

export const copyLayerLights: Operation<{ from: number; to: number }> = {
  name: "copy_layer_lights",
  description: "Gives a layer the colours set per key on another, in place of its own; its status lights stay, over them.",
  inputs: [
    { name: "from", kind: "integer", min: 0, description: "The layer whose colours are copied." },
    { name: "to", kind: "integer", min: 0, description: "The layer that gets them." },
  ],
  run(image, { from, to }, facts) {
    const missing = [from, to].find((layer) => !image.layers[layer]);
    if (missing !== undefined) return failed(`Layer ${missing} does not exist`);
    if (from === to) return { ok: true, image };
    const copied = image.scenes.filter((cell) => cell.layer === from).map((cell) => ({ ...cell, layer: to }));
    return withLighting(image, facts, { scenes: [...image.scenes.filter((cell) => cell.layer !== to), ...copied] });
  },
};

export const setLayerLights: Operation<{ layer: number; cells: ReadonlyArray<{ led: number; effect: LightingEffect }> }> = {
  name: "set_layer_lights",
  description: "Replaces every light set per key on a layer, its colours and its status lights, with these: keys not given one show the firmware's lights and the layers below.",
  inputs: [
    { name: "layer", kind: "integer", min: 0, description: "The layer the keys light on." },
    { name: "cells", kind: "value", list: true, description: "{ led, effect } for each lit key." },
  ],
  run(image, { layer, cells }, facts) {
    if (!image.layers[layer]) return failed(`Layer ${layer} does not exist`);
    const painted = oneCellPerKey(cells.map((cell): LightingSceneCell => ({ layer, led_id: cell.led, effect: cell.effect })));
    return withLighting(image, facts, {
      scenes: [...image.scenes.filter((cell) => cell.layer !== layer), ...painted],
      rules: withoutStatusLights(image.runtimeConditionalScenes, layer),
    });
  },
};

export const setRules: Operation<{ rules: Rules }> = {
  name: "set_rules",
  description: "Replaces the whole condition rule table with these rules, in this order: later rules win keys they share.",
  inputs: [{ name: "rules", kind: "value", list: true, description: "{ cell: { led_id, effect, conditions }, … } for each rule, top to bottom." }],
  run(image, { rules }, facts) {
    return withLighting(image, facts, { rules: [...rules] });
  },
};

export const setConnectionKey: Operation<ConnectionKeyPreset> = {
  name: "set_connection_key",
  description: "Makes a key switch to a Bluetooth profile or to USB on a layer, with a status light that shows that connection's state.",
  inputs: [
    { name: "layer", kind: "integer", min: 0, description: "The layer the key is on." },
    { name: "row", kind: "integer", min: 0, description: "The key's row." },
    { name: "col", kind: "integer", min: 0, description: "The key's column." },
    { name: "led", kind: "integer", min: 0, description: "The key's LED." },
    { name: "kind", kind: "value", description: "{ type: ble, slot } for a Bluetooth profile (slots from 0), or { type: usb }." },
  ],
  run(image, { layer, row, col, led, kind }, facts) {
    const profile = kind?.type === "ble" && Number.isInteger(kind.slot) && kind.slot >= 0;
    if (!profile && kind?.type !== "usb") return failed("kind must be { type: ble, slot } or { type: usb }");
    if (kind.type === "ble" && kind.slot >= facts.bleProfiles) return failed(noProfile(kind.slot, facts));
    const bound = withKeys(image, facts.cols, [{ layer, row, col, action: connectionKeyAction(kind) }]);
    if (typeof bound === "string") return failed(bound);
    const light: KeyLight = kind.type === "ble" ? { kind: "bluetooth", profile: kind.slot } : { kind: "usb" };
    return setKeyLight.run(bound, { layer, leds: [led], light }, facts);
  },
};

export const setBatteryBar: Operation<BatteryBarPreset> = {
  name: "set_battery_bar",
  description: "Makes keys a battery bar on a layer: they light one after the other as a half's battery fills. It replaces that half's battery lights on the layer.",
  inputs: [
    { name: "layer", kind: "integer", min: 0, description: "The layer the bar shows on." },
    { name: "node", kind: "integer", min: 0, description: "Whose battery: 0 the keyboard or its left half, 1 the right half." },
    { name: "leds", kind: "integer", list: true, min: 0, description: "The keys' LEDs, empty to full: three to eight." },
    { name: "style", kind: "choice", optional: true, values: ["bands", "stock"], description: "bands: equal bands, amber and red when low. stock: the whole bar green, yellow or red." },
  ],
  run(image, preset, facts) {
    if (!image.layers[preset.layer]) return failed(`Layer ${preset.layer} does not exist`);
    // Each key shows one status light: what a chosen key showed before goes.
    const cleared = preset.leds.reduce((rules, led) => withStatusLight(rules, preset.layer, led, null), image.runtimeConditionalScenes);
    try {
      return withLighting(image, facts, { rules: replaceBatteryBar(cleared, preset) });
    } catch (error) {
      return failed(reason(error));
    }
  },
};

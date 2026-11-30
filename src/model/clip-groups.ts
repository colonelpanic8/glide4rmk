// The clipboard's text for layers and combos, as GLIDE's Magic Clipboard
// copies them: each with the behaviors it uses (as keys carry them, `clip.ts`)
// and the names of the layers where it was copied, so a key that turns on
// "Symbol" turns on Symbol wherever it is pasted. A layer brings its keys,
// encoders, own lights, its wake bit and the combos only on the copied layers;
// a combo keeps its layers as a mask of the copied keyboard's layers, read by
// those names. Read back only when every part has its shape. Pure.

import type { ComboDefinition, EncoderAction, KeyAction, LightingEffect } from "../vendor/rynk-wasm/rynk_wasm";
import { isComboDefinition, isEncoderAction, isKeyAction, isLightingEffect } from "./key-action-shape";
import { parseClipBehaviors, type ClipBehavior } from "./clip";

export const LAYERS_CLIP_KIND = "glide4rmk/layers";
export const COMBOS_CLIP_KIND = "glide4rmk/combos";

export interface ClipLight {
  led: number;
  effect: LightingEffect;
}

export interface ClipLayer {
  /** The slot it was copied from: what keys there name. */
  slot: number;
  name: string;
  /** Its keys, by offset (`row * cols + col`). */
  keys: KeyAction[];
  encoders: EncoderAction[];
  /** Its own lights. */
  lights: ClipLight[];
  /** It wakes the lights. */
  wake: boolean;
}

export interface ClipCombo {
  /** Its layers are the copied keyboard's: read them through `layerNames`. */
  combo: ComboDefinition;
  /** How the list named it: its name, else C and its slot ("C3"); a name is pasted with it. */
  label: string;
}

interface Copied {
  /** The board it was copied on (its profile's id); null for one GLIDE4RMK does not know. */
  board: string | null;
  /** The copied keyboard's layer names by slot, "" for an unnamed or empty one. */
  layerNames: string[];
  behaviors: ClipBehavior[];
}

export interface LayerClip extends Copied {
  layers: ClipLayer[];
  /** The combos only on the copied layers. */
  combos: ClipCombo[];
}

export interface ComboClip extends Copied {
  combos: ClipCombo[];
}

export function serializeLayerClip(clip: LayerClip): string {
  return JSON.stringify({ kind: LAYERS_CLIP_KIND, version: 1, ...clip });
}

export function serializeComboClip(clip: ComboClip): string {
  return JSON.stringify({ kind: COMBOS_CLIP_KIND, version: 1, ...clip });
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isIndex = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const listOf = <T>(raw: unknown, read: (each: unknown) => T | null): T[] | null => {
  if (!Array.isArray(raw)) return null;
  const out: T[] = [];
  for (const each of raw) {
    const item = read(each);
    if (item === null) return null;
    out.push(item);
  }
  return out;
};

function comboOf(raw: unknown): ClipCombo | null {
  if (!isObject(raw) || !isComboDefinition(raw.combo)) return null;
  return { combo: raw.combo as ComboDefinition, label: typeof raw.label === "string" ? raw.label : "" };
}

function layerOf(raw: unknown): ClipLayer | null {
  if (!isObject(raw) || !isIndex(raw.slot) || typeof raw.name !== "string") return null;
  const keys = listOf(raw.keys, (each) => (isKeyAction(each) ? (each as KeyAction) : null));
  const encoders = listOf(raw.encoders, (each) => (isEncoderAction(each) ? (each as EncoderAction) : null));
  const lights = listOf(raw.lights, (each) =>
    isObject(each) && isIndex(each.led) && isLightingEffect(each.effect) ? { led: each.led, effect: each.effect as LightingEffect } : null,
  );
  if (!keys || !encoders || !lights || keys.length === 0) return null;
  return { slot: raw.slot, name: raw.name, keys, encoders, lights, wake: raw.wake === true };
}

function copiedOf(parsed: Record<string, unknown>): Copied | null {
  const layerNames = listOf(parsed.layerNames, (each) => (typeof each === "string" ? each : null));
  const behaviors = parseClipBehaviors(parsed.behaviors);
  if (!layerNames || !behaviors) return null;
  return { board: typeof parsed.board === "string" ? parsed.board : null, layerNames, behaviors };
}

/** The layers a parsed clip holds, or null when it holds none or a part has no shape. */
export function layerClipOf(parsed: Record<string, unknown>): LayerClip | null {
  const copied = copiedOf(parsed);
  const layers = listOf(parsed.layers, layerOf);
  const combos = listOf(parsed.combos, comboOf);
  if (!copied || !layers || !combos || layers.length === 0) return null;
  return { ...copied, layers, combos };
}

/** The combos a parsed clip holds, or null when it holds none or a part has no shape. */
export function comboClipOf(parsed: Record<string, unknown>): ComboClip | null {
  const copied = copiedOf(parsed);
  const combos = listOf(parsed.combos, comboOf);
  if (!copied || !combos || combos.length === 0) return null;
  return { ...copied, combos };
}

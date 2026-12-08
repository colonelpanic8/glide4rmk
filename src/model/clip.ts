// The key clipboard's text, written on Copy and read on Paste. Version 2 holds
// a group of keys, each placed relative to the top-left copied key, with the
// behaviors they use (tap patterns, macros, profiles and what those use in
// turn), and on a board that stores lights each key's light on the copied
// layer, for Paste style. Version 1 held one key's action; it is still read, as one key. Read
// back only when every action is one the keyboard can store (`isKeyAction`)
// and every behavior has its kind's shape, so nothing malformed reaches the
// layout. Pure.

import type { KeyAction, LightingEffect } from "../vendor/rynk-wasm/rynk_wasm";
import { isFork, isKeyAction, isLightingEffect, isMacroOps, isMorse, isMorseProfile } from "./key-action-shape";
import { BEHAVIOR_KINDS, type BehaviorKind } from "./behavior-labels";
import type { RelativePlace } from "./key-grid";

// The app's former name: a format others have on their clipboard, never renamed.
export const KEY_CLIP_KIND = "rynkbench/key-action";
export const KEYS_CLIP_KIND = "rynkbench/keys";

/** A behavior the copied keys use, as it was where it was copied from. */
export interface ClipBehavior {
  kind: Exclude<BehaviorKind, "forks">;
  /** The slot it was copied from: what the keys name. */
  slot: number;
  value: unknown;
  name: string;
  description: string;
  /** A profile's hold-trigger positions (matrix places). */
  positions?: { row: number; col: number }[];
}

export interface ClipKey {
  place: RelativePlace;
  action: KeyAction;
  /** Its light (scene cell) on the copied layer, null for none; absent when
   *  the key has no LED or was copied without lights. */
  light?: LightingEffect | null;
}

/** What the key clipboard holds. */
export interface KeyClip {
  /** The board it was copied on (its profile's id); null for one GLIDE4RMK does not know. */
  board: string | null;
  keys: ClipKey[];
  behaviors: ClipBehavior[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isIndex = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

/** Whether a value is a behavior of its kind, every part of it: a pasted text
 *  is not trusted, and Guard judges references, not shapes. */
export function behaviorFits(kind: BehaviorKind, value: unknown): boolean {
  switch (kind) {
    case "macros":
      return isMacroOps(value);
    case "morse":
      return isMorse(value);
    case "forks":
      return isFork(value);
    case "profiles":
      return isMorseProfile(value);
  }
}

/** The text Copy puts on the clipboard. */
export function serializeKeyClip(clip: KeyClip): string {
  return JSON.stringify({ kind: KEYS_CLIP_KIND, version: 2, ...clip });
}

/** The version 1 text: one key's action, as clips copied before groups have it. */
export function serializeKeyAction(action: KeyAction): string {
  return JSON.stringify({ kind: KEY_CLIP_KIND, version: 1, action });
}

function placeOf(raw: unknown): RelativePlace | null {
  if (!isObject(raw)) return null;
  if ("thumb" in raw) return isIndex(raw.thumb) && (raw.side === "same" || raw.side === "other") ? { thumb: raw.thumb, side: raw.side } : null;
  return Number.isInteger(raw.row) && Number.isInteger(raw.col) ? { row: raw.row as number, col: raw.col as number } : null;
}

function behaviorOf(raw: unknown): ClipBehavior | null {
  if (!isObject(raw) || !isIndex(raw.slot)) return null;
  const kind = raw.kind as ClipBehavior["kind"];
  if (!BEHAVIOR_KINDS.includes(kind) || (kind as BehaviorKind) === "forks" || !behaviorFits(kind, raw.value)) return null;
  const positions = Array.isArray(raw.positions) ? raw.positions.filter((p) => isObject(p) && isIndex(p.row) && isIndex(p.col)) : undefined;
  if (positions && positions.length !== (raw.positions as unknown[]).length) return null;
  return {
    kind,
    slot: raw.slot,
    value: raw.value,
    name: typeof raw.name === "string" ? raw.name : "",
    description: typeof raw.description === "string" ? raw.description : "",
    ...(positions ? { positions: positions.map((p) => ({ row: p.row as number, col: p.col as number })) } : {}),
  };
}

/** The behaviors a clip carries, or null when one has no shape. */
export function parseClipBehaviors(raw: unknown): ClipBehavior[] | null {
  if (!Array.isArray(raw)) return null;
  const behaviors: ClipBehavior[] = [];
  for (const each of raw) {
    const behavior = behaviorOf(each);
    if (!behavior) return null;
    behaviors.push(behavior);
  }
  return behaviors;
}

/** A clipboard text as JSON, or null when it is not an object. */
export function clipObject(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return isObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** What a clipboard text holds, or null when it holds no keys (another app's
 *  text, another version, an action the keyboard cannot store). */
export function parseKeyClip(text: string): KeyClip | null {
  const parsed = clipObject(text);
  return parsed && keyClipOf(parsed);
}

/** The keys a parsed clip holds, or null. */
export function keyClipOf(parsed: Record<string, unknown>): KeyClip | null {
  if (parsed.kind === KEY_CLIP_KIND && parsed.version === 1) {
    return isKeyAction(parsed.action) ? { board: null, keys: [{ place: { row: 0, col: 0 }, action: parsed.action as KeyAction }], behaviors: [] } : null;
  }
  if (parsed.kind !== KEYS_CLIP_KIND || parsed.version !== 2 || !Array.isArray(parsed.keys)) return null;
  const keys: ClipKey[] = [];
  for (const raw of parsed.keys) {
    const place = isObject(raw) ? placeOf(raw.place) : null;
    if (!place || !isKeyAction(raw.action)) return null;
    if (raw.light !== undefined && raw.light !== null && !isLightingEffect(raw.light)) return null;
    const light = raw.light === undefined ? {} : { light: raw.light as LightingEffect | null };
    keys.push({ place, action: raw.action as KeyAction, ...light });
  }
  const behaviors = parseClipBehaviors(parsed.behaviors);
  if (!behaviors || keys.length === 0) return null;
  return { board: typeof parsed.board === "string" ? parsed.board : null, keys, behaviors };
}

const byText = <T>(items: readonly T[]) => items.map((item) => JSON.stringify(item)).sort();

/** Whether two clips hold the same keys in the same shape with the same
 *  behaviors, whatever order they were picked in. */
export function sameClip(a: KeyClip, b: KeyClip): boolean {
  if (a.board !== b.board || a.keys.length !== b.keys.length || a.behaviors.length !== b.behaviors.length) return false;
  const keys = [byText(a.keys), byText(b.keys)];
  const behaviors = [byText(a.behaviors), byText(b.behaviors)];
  return keys[0].every((key, i) => key === keys[1][i]) && behaviors[0].every((one, i) => one === behaviors[1][i]);
}

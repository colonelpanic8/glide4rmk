// The key clipboard's text: one key's action as versioned JSON, written on
// Copy and read on Paste. Read back only when the action is one the keyboard
// can store (`isKeyAction`), so nothing malformed reaches the layout. Pure.

import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { isKeyAction } from "./key-action-shape";

// The app's former name: a format others have on their clipboard, never renamed.
const KEY_CLIP_KIND = "rynkbench/key-action";
const KEY_CLIP_VERSION = 1;

interface KeyClip {
  kind: typeof KEY_CLIP_KIND;
  version: typeof KEY_CLIP_VERSION;
  action: KeyAction;
}

/** The text Copy puts on the clipboard for one key's action. */
export function serializeKeyAction(action: KeyAction): string {
  const clip: KeyClip = { kind: KEY_CLIP_KIND, version: KEY_CLIP_VERSION, action };
  return JSON.stringify(clip);
}

/** The action a clipboard text holds, or null when it holds none (another
 *  app's text, another version, an action the keyboard cannot store). */
export function parseKeyActionClipboard(text: string): KeyAction | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const clip = parsed as Record<string, unknown>;
  if (clip.kind !== KEY_CLIP_KIND || clip.version !== KEY_CLIP_VERSION) return null;
  return isKeyAction(clip.action) ? (clip.action as KeyAction) : null;
}

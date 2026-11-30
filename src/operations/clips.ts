// What a clipboard text holds, of everything the Magic Clipboard copies: keys
// (`model/clip.ts`), layers or combos (`model/clip-groups.ts`), behaviors
// (`behavior-text.ts`). Our text from another version is refused with
// GLIDE's words; anything else, or ours with a part out of shape, is null. Pure.

import { clipObject, keyClipOf, KEY_CLIP_KIND, KEYS_CLIP_KIND, serializeKeyClip, type KeyClip } from "../model/clip";
import { comboClipOf, COMBOS_CLIP_KIND, layerClipOf, LAYERS_CLIP_KIND, serializeComboClip, serializeLayerClip, type ComboClip, type LayerClip } from "../model/clip-groups";
import { BEHAVIORS_MARK, behaviorsAsText, behaviorsFromText, type CopiedBehavior } from "./behavior-text";
import { OTHER_VERSION } from "./clip-words";

export type AnyClip =
  | { kind: "keys"; clip: KeyClip }
  | { kind: "layers"; clip: LayerClip }
  | { kind: "combos"; clip: ComboClip }
  | { kind: "behaviors"; items: CopiedBehavior[] };

export type ClipKind = AnyClip["kind"];

const VERSIONS: Record<string, readonly unknown[]> = {
  [KEY_CLIP_KIND]: [1],
  [KEYS_CLIP_KIND]: [2],
  [LAYERS_CLIP_KIND]: [1],
  [COMBOS_CLIP_KIND]: [1],
};

/** What the text holds; a message when it is ours but cannot be pasted; null when it is not ours. */
export function readClip(text: string): AnyClip | string | null {
  const parsed = clipObject(text);
  if (!parsed) return null;
  if (parsed.format === BEHAVIORS_MARK) {
    if (parsed.version !== 1) return OTHER_VERSION;
    const items = behaviorsFromText(text);
    return typeof items === "string" ? null : { kind: "behaviors", items };
  }
  const versions = typeof parsed.kind === "string" ? VERSIONS[parsed.kind] : undefined;
  if (!versions) return null;
  if (!versions.includes(parsed.version)) return OTHER_VERSION;
  if (parsed.kind === LAYERS_CLIP_KIND) {
    const clip = layerClipOf(parsed);
    return clip ? { kind: "layers", clip } : null;
  }
  if (parsed.kind === COMBOS_CLIP_KIND) {
    const clip = comboClipOf(parsed);
    return clip ? { kind: "combos", clip } : null;
  }
  const clip = keyClipOf(parsed);
  return clip ? { kind: "keys", clip } : null;
}

/** How many items a clip holds. */
export function clipCount(clip: AnyClip): number {
  switch (clip.kind) {
    case "keys":
      return clip.clip.keys.length;
    case "layers":
      return clip.clip.layers.length;
    case "combos":
      return clip.clip.combos.length;
    case "behaviors":
      return clip.items.length;
  }
}

/** The text Copy puts on the clipboard. */
export function serializeOf(clip: AnyClip): string {
  switch (clip.kind) {
    case "keys":
      return serializeKeyClip(clip.clip);
    case "layers":
      return serializeLayerClip(clip.clip);
    case "combos":
      return serializeComboClip(clip.clip);
    case "behaviors":
      return behaviorsAsText(clip.items);
  }
}

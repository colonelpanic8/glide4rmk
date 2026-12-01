// What the key editor shows for the selected key, as GLIDE does: the value of
// the slot being edited, the tab it belongs to (Pick Key, Switch Layer, Other
// Behaviors) and the tile that is it, bordered and scrolled to. Also what a
// behavior's editor uses to open its picker on the action being edited. No React.

import type { Action, ModifierCombination } from "../../model/action-types";
import { noModifiers } from "../../model/slots";
import type { KeySlots, Slot } from "../../model/key-slots";
import { KEY_OF_MODIFIER } from "../../model/modifier-keys";
import type { EditorTab } from "./editorTabs";
import { LAYER_ACTION_KINDS, type LayerKind } from "./layer-kinds";
import type { Pick, Tile, TileGroup } from "./pickTiles";
import { MODIFIER_ORDER, type Modifier } from "../keyface/modifiers";

/** The value of `slot` on a key with these slots: a tap pattern or Transparent is the whole key. */
export function slotValue(slots: KeySlots, slot: Slot): Pick | null {
  if (slots.kind === "transparent") return "Transparent";
  if (slots.kind === "morse") return { Morse: slots.index };
  if (slots.kind === "other") return null;
  return slots[slot];
}

const record = (value: Pick | null): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

/** How a value switches a layer, as Switch Layer offers it; a layer held in On Hold is "hold layer, tap key". */
export function layerChoice(value: Pick | null, slot: Slot): { kind: LayerKind; layer: number } | null {
  const action = record(value);
  if (!action) return null;
  const kind = LAYER_ACTION_KINDS.find((option) => typeof action[option.id] === "number");
  if (!kind) return null;
  const layer = action[kind.id] as number;
  return kind.id === "LayerOn" && slot === "hold" ? { kind: "HoldTap", layer } : { kind: kind.id, layer };
}

/** The tab a value is picked in: a layer switch in Switch Layer, a macro, tap
 *  pattern or one-shot modifier in Other Behaviors, everything else in Pick Key. */
export function tabFor(value: Pick | null, slot: Slot): EditorTab {
  if (layerChoice(value, slot)) return "layer";
  const action = record(value);
  if (action && ("TriggerMacro" in action || "Morse" in action || "OneShotModifier" in action)) return "behaviors";
  return "pick";
}

/** Whether a tile puts exactly this value on the key. */
export function samePick(tile: Pick, value: Pick): boolean {
  return JSON.stringify(tile) === JSON.stringify(value);
}

/** The nearest tile for a value no tile is: the key under a key with
 *  modifiers, or the modifier key for one modifier held (a home-row mod's hold). */
function nearest(value: Pick): Action | null {
  const action = record(value);
  const pair = action?.KeyWithModifier as [unknown, unknown] | undefined;
  if (pair) return { Key: { Hid: pair[0] } } as Action;
  const held = action?.Modifier as Record<string, boolean> | undefined;
  const on = held ? Object.keys(held).filter((name) => held[name]) : [];
  const key = on.length === 1 ? (KEY_OF_MODIFIER as Record<string, string>)[on[0]] : undefined;
  return key ? ({ Key: { Hid: key } } as Action) : null;
}

/** The tile that is `value` among `groups`: the same action, else the nearest
 *  (above); null when no tile is it. */
export function tileFor(groups: readonly TileGroup[], value: Pick | null): { group: TileGroup; tile: Tile } | null {
  if (value === null) return null;
  const find = (wanted: Pick) => {
    for (const group of groups) {
      const tile = group.tiles.find((candidate) => samePick(candidate.action, wanted));
      if (tile) return { group, tile };
    }
    return null;
  };
  const near = nearest(value);
  return find(value) ?? (near ? find(near) : null);
}

/** The modifier chips that show a key with modifiers (Alt+F4: Alt, on the
 *  left), as GLIDE arms them for the value being edited; null for any other value. */
export function chipsFor(value: Pick | null): { side: "left" | "right"; armed: Modifier[] } | null {
  const pair = record(value)?.KeyWithModifier as [unknown, Record<string, boolean>] | undefined;
  if (!pair) return null;
  const on = (side: "left" | "right") => MODIFIER_ORDER.filter((modifier) => pair[1][`${side}_${modifier}`]);
  const side = on("right").length > on("left").length ? "right" : "left";
  return { side, armed: on(side) };
}

/** The key a value types and its modifiers: a plain key or a key with
 *  modifiers; null for anything else (a layer, a macro, a held modifier). */
export function keyWithModifiers(value: Pick | null): { hid: string; mods: ModifierCombination } | null {
  const action = record(value);
  const pair = action?.KeyWithModifier as [string, ModifierCombination] | undefined;
  if (pair) return { hid: pair[0], mods: pair[1] };
  const key = action?.Key as { Hid?: string } | undefined;
  return key && typeof key.Hid === "string" ? { hid: key.Hid, mods: noModifiers() } : null;
}

/** The key with one modifier on `side` turned on or off, as GLIDE's chips do on
 *  the current key: no modifiers left is the plain key again. */
export function withModifierToggled(value: Pick | null, side: "left" | "right", modifier: Modifier): Action | null {
  const key = keyWithModifiers(value);
  if (!key) return null;
  const flag = `${side}_${modifier}` as keyof ModifierCombination;
  const mods = { ...key.mods, [flag]: !key.mods[flag] };
  return (Object.values(mods).some(Boolean) ? { KeyWithModifier: [key.hid, mods] } : { Key: { Hid: key.hid } }) as Action;
}

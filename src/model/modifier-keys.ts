// The eight modifier keys and the modifier each one holds, both ways: LGui is
// left_gui. One table for key faces, labels, the RMK notation and the picker. Pure.

import type { Action, HidKeyCode, ModifierCombination } from "./action-types";
import { noModifiers } from "./slots";

export type ModifierFlag = keyof ModifierCombination;

/** The modifier keys, as the modifier each one holds. */
export const MODIFIER_KEYS = {
  LCtrl: "left_ctrl",
  LShift: "left_shift",
  LAlt: "left_alt",
  LGui: "left_gui",
  RCtrl: "right_ctrl",
  RShift: "right_shift",
  RAlt: "right_alt",
  RGui: "right_gui",
} as const satisfies Partial<Record<HidKeyCode, ModifierFlag>>;

export type ModifierKey = keyof typeof MODIFIER_KEYS;

/** The modifier a key holds, when it is a modifier key. */
export function modifierOfKey(code: string): ModifierFlag | undefined {
  return (MODIFIER_KEYS as Record<string, ModifierFlag>)[code];
}

/** The key that holds a modifier: left_gui is LGui. */
export const KEY_OF_MODIFIER = Object.fromEntries(
  Object.entries(MODIFIER_KEYS).map(([key, flag]) => [flag, key]),
) as Record<ModifierFlag, ModifierKey>;

/** The modifiers an action holds: a Modifier action's, or the one a modifier key
 *  (LShift …) holds; null for anything else. */
export function heldModifiers(action: Action | undefined): ModifierCombination | null {
  if (typeof action !== "object") return null;
  if ("Modifier" in action) return action.Modifier;
  const flag = "Key" in action && typeof action.Key === "object" && "Hid" in action.Key ? modifierOfKey(action.Key.Hid) : undefined;
  return flag ? { ...noModifiers(), [flag]: true } : null;
}

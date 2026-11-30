// Whether a value is a key action the keyboard can store, for callers that are
// not TypeScript (a Flow, an assistant): a malformed action is refused with a
// plain message instead of reaching the write path. Checks every shape and HID
// key; the names of lighting, consumer, system and steno keys are checked as
// names only, as the firmware's lists are not in the model. Pure.

import { HID_CODES } from "./hid-codes";

const HID = new Set<string>(HID_CODES);
const MODIFIER_KEYS = new Set(["LCtrl", "LShift", "LAlt", "LGui", "RCtrl", "RShift", "RAlt", "RGui"]);
const MODIFIER_FIELDS = ["left_ctrl", "left_shift", "left_alt", "left_gui", "right_ctrl", "right_shift", "right_alt", "right_gui"];
const KEYBOARD_ACTIONS = new Set([
  "Bootloader", "Reboot", "ClearEeprom", "ComboOn", "ComboOff", "ComboToggle", "CapsWordToggle",
  "OutputUsb", "OutputBluetooth", "UnicodeModeCycle", "MaintenanceModeToggle", "CtrlGuiSwapToggle",
]);
const SPECIAL_KEYS = new Set(["GraveEscape", "Repeat"]);

type Check = (value: unknown) => boolean;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const count: Check = (value) => Number.isInteger(value) && (value as number) >= 0;
const name: Check = (value) => typeof value === "string" && value.length > 0;
const hid: Check = (value) => typeof value === "string" && HID.has(value);
const modifiers: Check = (value) =>
  isObject(value) && Object.keys(value).length === MODIFIER_FIELDS.length && MODIFIER_FIELDS.every((field) => typeof value[field] === "boolean");
const tuple = (...parts: Check[]): Check => (value) =>
  Array.isArray(value) && value.length === parts.length && parts.every((check, index) => check(value[index]));
const keyCode: Check = (value) =>
  isObject(value) && Object.keys(value).length === 1 &&
  ("Hid" in value ? hid(value.Hid) : "Consumer" in value ? name(value.Consumer) : "SystemControl" in value && name(value.SystemControl));

/** Each tagged Action variant and the check for its content. */
const ACTION_VARIANTS: Record<string, Check> = {
  Key: keyCode,
  Modifier: modifiers,
  KeyWithModifier: tuple(hid, modifiers),
  LayerOn: count,
  LayerOnWithModifier: tuple(count, modifiers),
  LayerOff: count,
  LayerToggle: count,
  DefaultLayer: count,
  LayerToggleOnly: count,
  TriggerMacro: count,
  OneShotLayer: count,
  OneShotModifier: modifiers,
  OneShotKey: hid,
  Light: name,
  KeyboardControl: (value) => typeof value === "string" && KEYBOARD_ACTIONS.has(value),
  Special: (value) => typeof value === "string" && SPECIAL_KEYS.has(value),
  User: count,
  PersistentDefaultLayer: count,
  Unicode: count,
  Steno: name,
};
const BARE_ACTIONS = new Set(["No", "TriLayerLower", "TriLayerUpper"]);

function isAction(value: unknown): boolean {
  if (typeof value === "string") return BARE_ACTIONS.has(value);
  if (!isObject(value) || Object.keys(value).length !== 1) return false;
  const [tag] = Object.keys(value);
  return ACTION_VARIANTS[tag]?.(value[tag]) ?? false;
}

const KEY_ACTION_VARIANTS: Record<string, Check> = {
  Single: isAction,
  Tap: isAction,
  TapHold: tuple(isAction, isAction, count),
  Morse: count,
  LayerModTap: tuple(count, (value) => typeof value === "string" && MODIFIER_KEYS.has(value), hid),
};

/** Whether `value` is a key action the keyboard can store. */
export function isKeyAction(value: unknown): boolean {
  if (value === "No" || value === "Transparent") return true;
  if (!isObject(value) || Object.keys(value).length !== 1) return false;
  const [tag] = Object.keys(value);
  return KEY_ACTION_VARIANTS[tag]?.(value[tag]) ?? false;
}

// Behaviors, checked as whole as keys are: what a clipboard text or a caller
// that is not TypeScript gives is stored only when every part has its shape.

const u16: Check = (value) => count(value) && (value as number) <= 0xffff;
const flags = (fields: readonly string[]): Check => (value) =>
  isObject(value) && Object.keys(value).length === fields.length && fields.every((field) => typeof value[field] === "boolean");
const MORSE_MODES = new Set(["PermissiveHold", "HoldOnOtherPress", "Normal", "TapUnlessInterrupted"]);
const PROFILE_FIELDS: Record<string, Check> = {
  unilateral_tap: (value) => typeof value === "boolean",
  opposite_hand_hold: (value) => typeof value === "boolean",
  enable_flow_tap: (value) => typeof value === "boolean",
  retro_tap: (value) => typeof value === "boolean",
  hold_trigger_on_release: (value) => typeof value === "boolean",
  mode: (value) => typeof value === "string" && MORSE_MODES.has(value),
  hold_timeout_ms: u16,
  gap_timeout_ms: u16,
  quick_tap_timeout_ms: u16,
  prior_idle_time_ms: u16,
};

/** Whether `value` is a tap-hold profile: known fields only, each unset or of its kind. */
export function isMorseProfile(value: unknown): boolean {
  return isObject(value) && Object.entries(value).every(([field, set]) => field in PROFILE_FIELDS && (set === undefined || set === null || PROFILE_FIELDS[field](set)));
}

/** Whether `value` is a tap pattern: a profile and at least one pattern with its action. */
export function isMorse(value: unknown): boolean {
  if (!isObject(value) || Object.keys(value).some((field) => field !== "profile" && field !== "actions")) return false;
  const pattern: Check = (each) => u16(each) && (each as number) >= 1;
  return isMorseProfile(value.profile) && Array.isArray(value.actions) && value.actions.length > 0 && value.actions.every(tuple(pattern, isAction));
}

const MACRO_OPS: Record<string, Check> = { Tap: isAction, Press: isAction, Release: isAction, Delay: u16, Char: (value) => count(value) && (value as number) <= 0x10ffff };

/** Whether `value` is a macro: at least one step, each of its kind. */
export function isMacroOps(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.every((op) => {
    if (op === "PauseForRelease") return true;
    if (!isObject(op) || Object.keys(op).length !== 1) return false;
    const [tag] = Object.keys(op);
    return MACRO_OPS[tag]?.(op[tag]) ?? false;
  });
}

const STATE_BITS = { modifiers: modifiers, leds: flags(["num_lock", "caps_lock", "scroll_lock", "compose", "kana"]), mouse: flags([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `button${n}`)) };
const stateBits: Check = (value) =>
  isObject(value) && Object.keys(value).length === 3 && Object.entries(STATE_BITS).every(([field, check]) => check(value[field]));
const FORK_FIELDS: Record<string, Check> = {
  trigger: isKeyAction,
  negative_output: isKeyAction,
  positive_output: isKeyAction,
  match_any: stateBits,
  match_none: stateBits,
  kept_modifiers: modifiers,
  bindable: (value) => typeof value === "boolean",
  layers: (value) => count(value) && (value as number) <= 0xffffffff,
};

/** Whether `value` is a fork, every field of its kind. */
export function isFork(value: unknown): boolean {
  return isObject(value) && Object.keys(value).length === Object.keys(FORK_FIELDS).length &&
    Object.entries(FORK_FIELDS).every(([field, check]) => check(value[field]));
}

// What a copied layer or combo holds besides keys, checked the same way.

const fields = (shape: Record<string, Check>): Check => (value) =>
  isObject(value) && Object.keys(value).length === Object.keys(shape).length && Object.entries(shape).every(([field, check]) => check(value[field]));
const mask: Check = (value) => count(value) && (value as number) <= 0xffffffff;
const byte: Check = (value) => count(value) && (value as number) <= 0xff;
const list = (each: Check, least = 0): Check => (value) => Array.isArray(value) && value.length >= least && value.every(each);

/** Whether `value` is an encoder's two actions. */
export const isEncoderAction: Check = fields({ clockwise: isKeyAction, counter_clockwise: isKeyAction });

const position = fields({ row: byte, col: byte });

/** Whether `value` is a combo, by its keys' actions or by their places. */
export function isComboDefinition(value: unknown): boolean {
  if (!isObject(value) || Object.keys(value).length !== 1) return false;
  if ("Actions" in value) return fields({ actions: list(isKeyAction), output: isKeyAction, layers: mask })(value.Actions);
  return "Positions" in value && fields({ positions: list(position), output: isKeyAction, layers: mask })(value.Positions);
}

const rgb = fields({ r: byte, g: byte, b: byte });
const EFFECTS: Record<string, Check> = {
  Solid: fields({ color: rgb }),
  Blink: fields({ color: rgb, period_ms: count, phase_ms: count, duty: count }),
  Breathe: fields({ color: rgb, period_ms: count, phase_ms: count, step_ms: count }),
};

/** Whether `value` is a lighting effect: a colour, blinking or breathing. */
export function isLightingEffect(value: unknown): boolean {
  if (!isObject(value) || Object.keys(value).length !== 1) return false;
  const [tag] = Object.keys(value);
  return EFFECTS[tag]?.(value[tag]) ?? false;
}

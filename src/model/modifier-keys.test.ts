import { describe, expect, it } from "vitest";
import { heldModifiers, KEY_OF_MODIFIER, MODIFIER_KEYS, modifierOfKey } from "./modifier-keys";
import { noModifiers } from "./slots";

describe("the modifier keys", () => {
  it("hold one modifier each, and every modifier has its key", () => {
    expect(Object.keys(KEY_OF_MODIFIER).sort()).toEqual(Object.keys(noModifiers()).sort());
    for (const [key, flag] of Object.entries(MODIFIER_KEYS)) expect(KEY_OF_MODIFIER[flag]).toBe(key);
  });

  it("know a modifier key from any other", () => {
    expect(modifierOfKey("RAlt")).toBe("right_alt");
    expect(modifierOfKey("A")).toBeUndefined();
  });
});

describe("the modifiers an action holds", () => {
  it("are a Modifier action's, or the one a modifier key holds", () => {
    const ctrl = { ...noModifiers(), left_ctrl: true };
    expect(heldModifiers({ Modifier: ctrl })).toEqual(ctrl);
    expect(heldModifiers({ Key: { Hid: "RGui" } })).toEqual({ ...noModifiers(), right_gui: true });
    expect(heldModifiers({ Key: { Hid: "A" } })).toBeNull();
    expect(heldModifiers("No")).toBeNull();
    expect(heldModifiers(undefined)).toBeNull();
  });
});

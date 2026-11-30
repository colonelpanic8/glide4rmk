import { describe, expect, it } from "vitest";
import { KEY_OF_MODIFIER, MODIFIER_KEYS, modifierOfKey } from "./modifier-keys";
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

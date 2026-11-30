import { describe, expect, it } from "vitest";
import { rynkNotation } from "./rynk-notation";

const mods = (set: string[]) =>
  Object.fromEntries(["left_ctrl", "left_shift", "left_alt", "left_gui", "right_ctrl", "right_shift", "right_alt", "right_gui"].map((name) => [name, set.includes(name)]));

describe("Rynk values as RMK writes them", () => {
  it("writes variants with their fields, and modifiers by name", () => {
    expect(rynkNotation({ TapHold: [{ Key: { Hid: "A" } }, { Modifier: mods(["left_gui"]) }, 3] })).toBe("TapHold(Key(Hid(A)), Modifier(LGui), 3)");
    expect(rynkNotation({ Single: { KeyWithModifier: ["C", mods(["left_ctrl", "left_shift"])] } })).toBe("Single(KeyWithModifier(C, LCtrl | LShift))");
    expect(rynkNotation("Transparent")).toBe("Transparent");
    expect(rynkNotation({ Morse: 2 })).toBe("Morse(2)");
  });

  it("writes a record of several fields with their names", () => {
    expect(rynkNotation({ row: 3, col: 1 })).toBe("{ row: 3, col: 1 }");
    expect(rynkNotation({ Modifier: mods([]) })).toBe("Modifier(none)");
  });
});

import { describe, expect, it } from "vitest";
import type { Action, Fork, KeyAction, MacroOp, Morse } from "../vendor/rynk-wasm/rynk_wasm";
import { emptyFork, emptyMorse } from "../model/slots";
import { DEFAULT_TAP_HOLD_PROFILE } from "../model/morse";
import { mapForkSlots, mapKeyActionSlots, mapMacroSlots, mapMorseSlots, type SlotChange } from "./sources";

const key = (code: string) => ({ Key: { Hid: code } }) as Action;
const macro = (index: number) => ({ TriggerMacro: index }) as Action;

/** Adds 10 to every macro, 20 to every tap pattern, 30 to every profile. */
const shift: SlotChange = (kind, index) => index + { macro: 10, morse: 20, profile: 30 }[kind];

describe("mapping the slots a binding names", () => {
  it("changes the macros, tap pattern and profile a key binding names, and nothing else", () => {
    expect(mapKeyActionSlots({ Single: macro(1) }, shift)).toEqual({ Single: macro(11) });
    expect(mapKeyActionSlots({ Tap: macro(2) }, shift)).toEqual({ Tap: macro(12) });
    expect(mapKeyActionSlots({ Morse: 3 }, shift)).toEqual({ Morse: 23 });
    expect(mapKeyActionSlots({ TapHold: [macro(1), key("A"), 4] }, shift)).toEqual({ TapHold: [macro(11), key("A"), 34] });
    expect(mapKeyActionSlots({ TapHold: [key("A"), key("B"), DEFAULT_TAP_HOLD_PROFILE] }, shift)).toEqual({
      TapHold: [key("A"), key("B"), DEFAULT_TAP_HOLD_PROFILE],
    });
    expect(mapKeyActionSlots({ Single: { LayerOn: 2 } } as KeyAction, shift)).toEqual({ Single: { LayerOn: 2 } });
    expect(mapKeyActionSlots("Transparent", shift)).toBe("Transparent");
  });

  it("changes the macros a tap pattern's actions and a macro's steps run", () => {
    const morse: Morse = { ...emptyMorse(), actions: [[2, macro(0)], [3, key("A")]] };
    expect(mapMorseSlots(morse, shift).actions).toEqual([[2, macro(10)], [3, key("A")]]);
    const ops: MacroOp[] = [{ Tap: macro(1) }, { Press: key("A") }, { Delay: 5 }, "PauseForRelease"];
    expect(mapMacroSlots(ops, shift)).toEqual([{ Tap: macro(11) }, { Press: key("A") }, { Delay: 5 }, "PauseForRelease"]);
  });

  it("changes a fork's trigger and both outputs", () => {
    const fork: Fork = { ...emptyFork(), trigger: { Morse: 1 }, negative_output: { Morse: 1 }, positive_output: { Single: macro(0) } };
    expect(mapForkSlots(fork, shift)).toMatchObject({ trigger: { Morse: 21 }, negative_output: { Morse: 21 }, positive_output: { Single: macro(10) } });
  });
});

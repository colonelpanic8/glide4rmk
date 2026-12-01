import { describe, expect, it } from "vitest";
import type { Fork, KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { emptyFork, noModifiers } from "./slots";
import { forkProblem, heldGroups, withHeldGroup, withOutputsSwapped } from "./fork-draft";

const key = (code: string) => ({ Single: { Key: { Hid: code } } }) as KeyAction;

describe("a fork's problems", () => {
  it("asks for the key, what it becomes, and what makes it change", () => {
    const fork: Fork = emptyFork();
    expect(forkProblem(fork)).toBe("Pick the key it changes");
    expect(forkProblem({ ...fork, trigger: key("Dot") })).toBe("Pick what it becomes");
    const both = { ...fork, trigger: key("Dot"), positive_output: key("Semicolon") };
    expect(forkProblem(both)).toBe("Pick what makes it change");
    expect(forkProblem({ ...both, match_any: { ...both.match_any, modifiers: { ...both.match_any.modifiers, left_shift: true } } })).toBeNull();
  });
});

const bits = (on: Partial<ReturnType<typeof noModifiers>>) => ({ ...emptyFork().match_any, modifiers: { ...noModifiers(), ...on } });

describe("a fork's held modifiers, as its sentence names them", () => {
  it("are either side, or the one side set", () => {
    expect(heldGroups(bits({ left_shift: true, right_shift: true, right_alt: true }))).toEqual([
      { group: "alt", side: "right" },
      { group: "shift", side: "both" },
    ]);
    expect(heldGroups(bits({}))).toEqual([]);
  });

  it("turn on and off for both sides at once", () => {
    const on = withHeldGroup(bits({}), "ctrl", true);
    expect(on.modifiers).toMatchObject({ left_ctrl: true, right_ctrl: true });
    expect(withHeldGroup(on, "ctrl", false).modifiers).toEqual(noModifiers());
  });
});

describe("a fork's outputs swapping", () => {
  it("swaps what it sends with the modifiers and otherwise, keeping its key", () => {
    const fork = { ...emptyFork(), trigger: { Single: { Key: { Hid: "Dot" } } }, positive_output: { Single: { Key: { Hid: "A" } } }, negative_output: "Transparent" } as Fork;
    const swapped = withOutputsSwapped(fork);
    expect(swapped).toMatchObject({ trigger: fork.trigger, positive_output: "Transparent", negative_output: fork.positive_output });
  });
});

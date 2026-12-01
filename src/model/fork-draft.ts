// What stops a fork (a key that becomes another while something is held) from
// being applied in its editor (ADR 0020). Pure.

import type { Fork, StateBits } from "../vendor/rynk-wasm/rynk_wasm";

export function anyStateBits(bits: StateBits): boolean {
  return Object.values(bits.modifiers).some(Boolean) || Object.values(bits.leds).some(Boolean) || Object.values(bits.mouse).some(Boolean);
}

export function forkProblem(fork: Fork): string | null {
  if (fork.trigger === "No") return "Pick the key it changes";
  if (fork.positive_output === "No") return "Pick what it becomes";
  if (!anyStateBits(fork.match_any)) return "Pick what makes it change";
  return null;
}

export type ModifierGroup = "ctrl" | "alt" | "shift" | "gui";

/** The modifier groups a fork's "with … held" names, as GLIDE's mod-morph
 *  does: a group is either side ("Shift"), or one side when only one is set. */
export function heldGroups(bits: StateBits): Array<{ group: ModifierGroup; side: "both" | "left" | "right" }> {
  const groups: ModifierGroup[] = ["ctrl", "alt", "shift", "gui"];
  return groups.flatMap((group) => {
    const left = bits.modifiers[`left_${group}`];
    const right = bits.modifiers[`right_${group}`];
    if (!left && !right) return [];
    return [{ group, side: left && right ? ("both" as const) : left ? ("left" as const) : ("right" as const) }];
  });
}

/** The bits with a group held on either side, or not at all. */
export function withHeldGroup(bits: StateBits, group: ModifierGroup, on: boolean): StateBits {
  return { ...bits, modifiers: { ...bits.modifiers, [`left_${group}`]: on, [`right_${group}`]: on } };
}


/** What it sends with the modifiers held and what it sends otherwise swap, as GLIDE's mod-morph cards do. */
export function withOutputsSwapped(fork: Fork): Fork {
  return { ...fork, positive_output: fork.negative_output, negative_output: fork.positive_output };
}

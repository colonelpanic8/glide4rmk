import { describe, expect, it } from "vitest";
import type { Action, Morse } from "../vendor/rynk-wasm/rynk_wasm";
import { behaviorsAsText, valueOf, type CopiedBehavior } from "../operations";
import type { BehaviorKind } from "../model/behavior-labels";
import type { KeyboardImage } from "../sync/image";
import { withTailorKey } from "../test/tailorkey";
import { wantOf } from "./draft/want";

/** What Copy writes for these slots of the image. */
function copyOf(image: KeyboardImage, places: readonly { kind: BehaviorKind; slot: number }[]): string {
  const items = places.map(({ kind, slot }) => ({ kind, value: valueOf(image, kind, slot), name: "", description: "", slot }) as CopiedBehavior);
  return behaviorsAsText(items);
}

describe("paste keeps the references between pasted behaviors, on TailorKey", () => {
  it("points a pasted tap pattern at the macro pasted with it", async () => {
    await withTailorKey(async (io, state) => {
      const before = wantOf(state());
      const runsMacro: Morse = { ...before.morse[0], actions: [[2, { TriggerMacro: 5 } as Action]] };
      expect((await io.apply("update_behavior", { kind: "morse", slot: 0, value: runsMacro })).ok).toBe(true);
      const text = copyOf(wantOf(state()), [
        { kind: "morse", slot: 0 },
        { kind: "macros", slot: 5 },
      ]);
      const steps = state().history.past.length;

      expect((await io.apply("paste_behaviors", { text })).ok).toBe(true);

      const after = wantOf(state());
      const newMacro = after.macroOps!.length - 1;
      const newMorse = after.morse.findIndex((morse, slot) => slot !== 0 && morse.actions.some(([, action]) => typeof action === "object" && "TriggerMacro" in action));
      expect(newMacro).toBeGreaterThan(5);
      expect(after.macroOps![newMacro]).toEqual(after.macroOps![5]);
      expect(after.morse[newMorse].actions).toEqual([[2, { TriggerMacro: newMacro }]]);
      expect(after.morse[0].actions).toEqual([[2, { TriggerMacro: 5 }]]);
      expect(state().history.past.length).toBe(steps + 1);
    });
  });

  it("points a pasted fork at the tap pattern pasted with it", async () => {
    await withTailorKey(async (io, state) => {
      const before = wantOf(state());
      expect(before.forks[0].trigger).toEqual({ Morse: 2 });
      const text = copyOf(before, [
        { kind: "forks", slot: 0 },
        { kind: "morse", slot: 2 },
      ]);

      expect((await io.apply("paste_behaviors", { text })).ok).toBe(true);

      const after = wantOf(state());
      const newFork = after.forks.findIndex((fork, slot) => slot !== 0 && fork.trigger !== "No");
      const newMorse = (after.forks[newFork].trigger as { Morse: number }).Morse;
      expect(newMorse).not.toBe(2);
      expect(after.morse[newMorse]).toEqual(before.morse[2]);
      expect(after.forks[newFork].negative_output).toEqual({ Morse: newMorse });
      expect(after.forks[newFork].positive_output).toEqual(before.forks[0].positive_output);
      expect(after.forks[0]).toEqual(before.forks[0]);
    });
  });

  it("leaves a reference to a behavior that was not copied where it was", async () => {
    await withTailorKey(async (io, state) => {
      const before = wantOf(state());
      expect((await io.apply("paste_behaviors", { text: copyOf(before, [{ kind: "forks", slot: 0 }]) })).ok).toBe(true);
      const after = wantOf(state());
      const newFork = after.forks.findIndex((fork, slot) => slot !== 0 && fork.trigger !== "No");
      expect(after.forks[newFork].trigger).toEqual({ Morse: 2 });
    });
  });
});

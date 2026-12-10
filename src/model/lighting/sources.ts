// Counting the light sources for the RGB Overview (ADR 0068): how many keys
// the condition rules light, and how many different lights (colour and timing)
// the layers' stored cells use, which the firmware keeps once each in a pool of
// its own (`build.sceneEffects`). Pure.

import type { LightingEffect, LightingSceneCell } from "../lighting-types";
import type { RuntimeLightingRule } from "../../session/types";

/** How many different LEDs the rules light. */
export function ruleKeys(rules: readonly RuntimeLightingRule[]): number {
  return new Set(rules.map((rule) => rule.cell.led_id)).size;
}

/** A light as the firmware's pool tells lights apart: its kind, colour and timing,
 *  canonicalized by key order so identical effects hash the same. */
export const lightKey = (effect: LightingEffect): string =>
  JSON.stringify(effect, (_, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );

/** How many different lights the stored cells use, all layers together. */
export function differentLights(scenes: readonly Pick<LightingSceneCell, "effect">[]): number {
  return new Set(scenes.map((cell) => lightKey(cell.effect))).size;
}

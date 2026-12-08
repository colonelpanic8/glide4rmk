import { describe, expect, it } from "vitest";
import type { LightingEffect } from "../lighting-types";
import { newRule } from "./rules";
import { differentLights, ruleKeys } from "./sources";

const red: LightingEffect = { Solid: { color: { r: 255, g: 0, b: 0 } } };
const blue: LightingEffect = { Solid: { color: { r: 0, g: 0, b: 255 } } };
const redBlink: LightingEffect = { Blink: { color: { r: 255, g: 0, b: 0 }, period_ms: 500, phase_ms: 0, duty: 128 } };

describe("the light sources' counts", () => {
  it("counts the keys the rules light, once each", () => {
    expect(ruleKeys([newRule(1, red), newRule(1, blue), newRule(4, red)])).toBe(2);
    expect(ruleKeys([])).toBe(0);
  });

  it("counts a colour with another timing as another light, as the firmware's pool does", () => {
    const cells = [red, red, blue, redBlink].map((effect) => ({ effect }));
    expect(differentLights(cells)).toBe(3);
  });
});

import { describe, expect, it } from "vitest";
import { sceneBudget, withLayerCells } from "../../model/lighting/scene-budget";
import { termFor, type Wording } from "../terms";
import { VOICES } from "../../test/voices";
import { budgetWords } from "./budget-words";

const lit = (layer: number, count: number) => Array.from({ length: count }, (_, led_id) => ({ layer, led_id }));
const names = [{ name: "Base" }, { name: "Cursor" }, { name: "Symbol" }, { name: "Magic" }];
const voiced = (voice: Wording) => (id: Parameters<typeof termFor>[0], values?: Parameters<typeof termFor>[2]) => termFor(id, voice, values);

describe("the scene-cell budget's words", () => {
  // The Glove80 the RGB scheme report shows: four lit layers on a table of 160.
  const before = sceneBudget([...lit(0, 80), ...lit(1, 46), ...lit(2, 45), ...lit(3, 33)], 160);

  it.each(VOICES)("lead with the consequence when over, in one voice (%s)", (voice) => {
    const words = budgetWords(voiced(voice), before, names, true);
    expect(words).toBe(termFor("lighting.budgetOverWith", voice, { used: 204, capacity: 160, layers: "Base (80), Cursor (46), Symbol (45) and Magic (33)", over: 44 }));
    expect(words.startsWith("This doesn't fit: 204 of 160 ")).toBe(true);
    expect(words.split(voice === "friendly" ? "all layers together" : "all layers").length).toBe(2);
    expect(words).not.toContain(voice === "friendly" ? "scene cells" : "key lights");
  });

  it.each(VOICES)("count and name the layers when it fits (%s)", (voice) => {
    const fits = withLayerCells(before, 1, 2);
    const used = { used: 160, capacity: 160 };
    expect(budgetWords(voiced(voice), fits, names, false)).toBe(`${termFor("lighting.budget", voice, used)}: Base (80), Symbol (45), Magic (33) and Cursor (2)`);
  });

  it.each(VOICES)("reports style-pool overflow distinctly when cells fit (%s)", (voice) => {
    const rainbow = Array.from({ length: 80 }, (_, i) => ({
      layer: 0,
      led_id: i,
      effect: { Solid: { color: { r: i, g: 0, b: 0 } } },
    }));
    const overStyles = sceneBudget(rainbow, 160, 64);
    expect(budgetWords(voiced(voice), overStyles, names, true)).toBe(
      termFor("lighting.budgetStylesOverWith", voice, { used: 80, capacity: 64, over: 16 }),
    );
    expect(budgetWords(voiced(voice), overStyles, names, false)).toBe(
      termFor("lighting.budgetStylesOver", voice, { used: 80, capacity: 64, over: 16 }),
    );
    const fitsStyles = sceneBudget(
      Array.from({ length: 10 }, (_, i) => ({
        layer: 0,
        led_id: i,
        effect: { Solid: { color: { r: i % 2, g: 0, b: 0 } } },
      })),
      160,
      64,
    );
    expect(budgetWords(voiced(voice), fitsStyles, names, false)).toBe(
      `${termFor("lighting.budget", voice, { used: 10, capacity: 160 })}: Base (10) · ${termFor("rgb.pool", voice, { used: 2, capacity: 64 })}`,
    );
    expect(budgetWords(voiced(voice), fitsStyles, names, false, { showPool: false })).toBe(
      `${termFor("lighting.budget", voice, { used: 10, capacity: 160 })}: Base (10)`,
    );
  });
});

// Layout properties' Layer lights tab (ADR 0068) on simulated boards, in both
// voices: every layer with how many keys it lights and its actions, the budget
// all layers share, and how layers light up and which wake the lights.

import { describe, expect, it } from "vitest";
import type { ConnectedBundle, WorkbenchState } from "../../model/workbench-state";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { stub48Board } from "../../session/mock/stub48";
import { renderInWorkbench } from "../../test/workbench";
import { openBundle } from "../../workbench/open";
import { speak, VOICES } from "../../test/voices";
import { termFor } from "../terms";
import { initialWorkbenchState } from "../../workbench";
import { LayerLightsSection } from "./LayerLightsSection";

async function onBoard(spec: BoardSpec, run: (bundle: ConnectedBundle) => void): Promise<void> {
  const session = await mockProvider(spec).connect();
  try {
    run(await openBundle(session));
  } finally {
    await session.close();
  }
}

const draw = (bundle: ConnectedBundle, state: Partial<WorkbenchState> = {}) => renderInWorkbench(<LayerLightsSection />, { bundle, state });
/** One layer's row. */
const row = (html: string, layer: number) => new RegExp(`data-layer-lights="${layer}".*?</li>`).exec(html)?.[0] ?? "";
const lit = (layer: number, count: number) => Array.from({ length: count }, (_, led) => ({ layer, led_id: led, effect: { Solid: { color: { r: 255, g: 0, b: 0 } } } }));

describe("Layer lights", () => {
  it.each(VOICES)("lists every layer with the keys it lights, and Clear and Copy only where it lights some (%s)", async (voice) => {
    speak(voice);
    await onBoard(glove80Board, (bundle) => {
      const used = bundle.scenes.length;
      const html = draw(bundle);
      expect([...html.matchAll(/data-layer-lights="(\d+)"/g)]).toHaveLength(bundle.caps.num_layers);
      // The Glove80's stock lights are on Lower (layer 1).
      expect(row(html, 1)).toContain(termFor("rgb.layerCount", voice, { count: used }));
      expect(row(html, 1)).toContain('data-action="clear"');
      expect(row(html, 1)).toContain('data-action="copy"');
      expect(row(html, 0)).toContain(termFor("rgb.layerNone", voice));
      expect(row(html, 0)).not.toContain("data-action");
      for (const layer of [0, 1]) expect(row(html, layer)).toContain(termFor("rgb.editOnKeys", voice));
      expect(html).toContain(termFor("lighting.budget", voice, { used, capacity: glove80Board.sceneCapacity! }));
    });
  });

  it("offers how layers light up and which wake the lights", async () => {
    speak("technical");
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle);
      expect(html).toContain("Top layer only");
      expect(html).toContain("Every active layer");
      expect(html).toContain("Wake the lights while they are off");
      // The Glove80's Magic layer (layer 2) wakes them.
      expect(html).toMatch(/aria-pressed="true"[^>]*>Magic</);
      expect(html).toMatch(/aria-pressed="false"[^>]*>Base</);
      expect(html).not.toContain("kept in this browser");
    });
  });

  it("says which layers to clear when the layout needs more than the keyboard holds", async () => {
    await onBoard({ ...glove80Board, sceneCapacity: 100 }, (bundle) => {
      const want = { ...initialWorkbenchState(bundle).want, scenes: [...lit(0, 80), ...lit(2, 30)] };
      for (const voice of VOICES) {
        speak(voice);
        const words = termFor("lighting.budgetOver", voice, { used: 110, capacity: 100, layers: "Base (80) and Magic (30)", over: 10 });
        expect(draw(bundle, { want })).toContain(words.replaceAll("'", "&#x27;"));
      }
      expect(draw(bundle, { want })).toMatch(/class="[^"]*text-danger[^"]*" data-scene-budget/);
    });
  });

  it("is not there on a keyboard without layer lights", async () => {
    await onBoard(stub48Board, (bundle) => {
      expect(draw(bundle)).toBe("");
    });
  });
});

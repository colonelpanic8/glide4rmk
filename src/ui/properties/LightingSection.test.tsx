// Layout properties' RGB Lighting tab (ADR 0016) on simulated boards: the
// Lights switch, brightness and background, Advanced only where the keyboard
// has something keyboard-wide to set, and Advanced's "how layers light up".

import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { ConnectedBundle, WorkbenchState } from "../../model/workbench-state";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { ortho60Board } from "../../session/mock/ortho60";
import { stub48Board } from "../../session/mock/stub48";
import { renderInWorkbench } from "../../test/workbench";
import { openBundle } from "../../workbench/open";
import { LayerLightingSettings } from "./LayerLightingSettings";
import { LightingSection } from "./LightingSection";
import { speak, VOICES } from "../../test/voices";
import { termFor } from "../terms";
import { initialWorkbenchState } from "../../workbench";

async function onBoard(spec: BoardSpec, run: (bundle: ConnectedBundle) => void): Promise<void> {
  const session = await mockProvider(spec).connect();
  try {
    run(await openBundle(session));
  } finally {
    await session.close();
  }
}

function draw(node: ReactElement, bundle: ConnectedBundle, state: Partial<WorkbenchState> = {}): string {
  return renderInWorkbench(node, { bundle, state });
}

describe("RGB Lighting", () => {
  it("shows the background with Advanced closed, and leaves the Lights switch to the RGB Overview", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(<LightingSection />, bundle);
      expect(html).toContain("Background");
      expect(html).not.toContain('role="switch"');
      expect(html).toMatch(/aria-expanded="false"[^>]*>.*Advanced/);
      expect(html).not.toContain("data-scene-budget");
    });
  });

  it("shows the background's colour, mode and speed while it is on", async () => {
    await onBoard(ortho60Board, (bundle) => {
      const html = draw(<LightingSection />, bundle);
      expect(html).toMatch(/type="checkbox"[^>]*checked=""/);
      for (const slider of ["Hue", "Saturation", "Value", "Speed"]) expect(html).toContain(`>${slider}</span>`);
      expect(html).toContain("Breathe");
    });
  });

  it("leaves Advanced out on a keyboard with no layer lights, rules or firmware lights", async () => {
    await onBoard(stub48Board, (bundle) => {
      const html = draw(<LightingSection />, bundle);
      expect(html).toContain("Background");
      expect(html).not.toContain("Advanced");
    });
  });
});

describe("RGB Lighting → Advanced → Layers", () => {
  it("counts the scene cells against the keyboard's, names the layers that use them, and offers how layers light up and which wake the lights", async () => {
    await onBoard(glove80Board, (bundle) => {
      speak("technical");
      const html = draw(<LayerLightingSettings />, bundle);
      const used = bundle.scenes.length;
      expect(html).toContain(termFor("lighting.budget", "technical", { used, capacity: glove80Board.sceneCapacity! }));
      expect(html).toContain(`: Lower (${used})`);
      expect(html).toContain("Top layer only");
      expect(html).toContain("Every active layer");
      expect(html).toContain("Wake the lights while they are off");
      // The Glove80's Magic layer (layer 2) wakes them.
      expect(html).toMatch(/aria-pressed="true"[^>]*>Magic</);
      expect(html).toMatch(/aria-pressed="false"[^>]*>Base</);
      expect(html).not.toContain("kept in this browser");
    });
  });

  it("counts what you want, and says which layers to clear when it needs more than the keyboard holds", async () => {
    await onBoard({ ...glove80Board, sceneCapacity: 100 }, (bundle) => {
      const lit = (layer: number, count: number) => Array.from({ length: count }, (_, led) => ({ layer, led_id: led, effect: { Solid: { color: { r: 255, g: 0, b: 0 } } } }));
      const want = { ...initialWorkbenchState(bundle).want, scenes: [...lit(0, 80), ...lit(2, 30)] };
      const html = draw(<LayerLightingSettings />, bundle, { want });
      for (const voice of VOICES) {
        speak(voice);
        const said = draw(<LayerLightingSettings />, bundle, { want });
        const words = termFor("lighting.budgetOver", voice, { used: 110, capacity: 100, layers: "Base (80) and Magic (30)", over: 10 });
        expect(said).toContain(words.replaceAll("'", "&#x27;"));
      }
      speak("technical");
      expect(html).toMatch(/class="[^"]*text-danger[^"]*" data-scene-budget/);
    });
  });

  it("is not there on a keyboard without layer lights", async () => {
    await onBoard(stub48Board, (bundle) => {
      expect(draw(<LayerLightingSettings />, bundle)).toBe("");
    });
  });
});

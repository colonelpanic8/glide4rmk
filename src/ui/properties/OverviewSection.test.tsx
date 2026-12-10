// The RGB Overview (ADR 0068) on simulated boards, in both voices: the one
// Lights switch and brightness, the light sources top to bottom with their
// state in plain words, and what the keyboard holds.

import { describe, expect, it } from "vitest";
import type { ConnectedBundle, WorkbenchState } from "../../model/workbench-state";
import type { LightingEffect } from "../../model/lighting-types";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { stub48Board } from "../../session/mock/stub48";
import { renderInWorkbench } from "../../test/workbench";
import { openBundle } from "../../workbench/open";
import { speak, VOICES } from "../../test/voices";
import { termFor } from "../terms";
import { initialWorkbenchState } from "../../workbench";
import { OverviewSection } from "./OverviewSection";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const blue: LightingEffect = { Solid: { color: { r: 0, g: 0, b: 200 } } };

async function onBoard(spec: BoardSpec, run: (bundle: ConnectedBundle) => void): Promise<void> {
  const session = await mockProvider(spec).connect();
  try {
    run(await openBundle(session));
  } finally {
    await session.close();
  }
}

function draw(bundle: ConnectedBundle, change: (state: WorkbenchState) => Partial<WorkbenchState> = () => ({})): string {
  const state = initialWorkbenchState(bundle);
  return renderInWorkbench(<OverviewSection />, { bundle, state: { ...state, ...change(state) } });
}

/** The sources in the order drawn. */
const order = (html: string) => [...html.matchAll(/data-source="(\w+)"/g)].map((match) => match[1]);
/** One source's row. */
const source = (html: string, id: string) => new RegExp(`data-source="${id}".*?</li>`).exec(html)?.[0] ?? "";

describe("the RGB Overview", () => {
  it("leads with the one Lights switch and brightness", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle);
      expect(html).toMatch(/role="switch" aria-checked="true"[^>]*><span[^>]*><span[^>]*>Lights<\/span><span[^>]*>On</);
      expect(html).toContain("Brightness");
      expect(html.match(/role="switch"/g)).toHaveLength(1);
    });
  });

  it("says the keyboard stays dark while the lights are off, and that a wake layer still lights it", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle, (state) => ({
        lightingState: { ...state.lightingState!, output_enabled: false },
        want: { ...state.want, lightingState: { ...state.want.lightingState!, output_enabled: false } },
      }));
      expect(html).toContain("Off: the keyboard stays dark");
      expect(html).toContain("A wake layer still turns the lights on while it is active.");
      expect(html).toMatch(/<label class="[^"]*opacity-40[^"]*"><span[^>]*>Brightness/);
    });
  });

  it("lists the sources top to bottom, as each covers the next", async () => {
    await onBoard(glove80Board, (bundle) => {
      expect(order(draw(bundle))).toEqual(["status", "tryOut", "layers", "effect", "background"]);
    });
  });

  it.each(VOICES)("names each source and its state in plain words (%s)", async (voice) => {
    speak(voice);
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle, (state) => ({
        want: { ...state.want, scenes: [{ layer: 0, led_id: 1, effect: red }, { layer: 0, led_id: 2, effect: blue }] },
      }));
      for (const id of ["rgb.status", "rgb.tryOut", "rgb.layers"] as const) expect(html).toContain(termFor(id, voice));
      expect(source(html, "layers")).toContain(termFor("rgb.layersLine", voice, { used: 2, layers: "Base (2)" }));
      expect(source(html, "layers")).toContain("Clear…");
      expect(source(html, "tryOut")).toContain(">None<");
      expect(source(html, "tryOut")).not.toContain("data-remove");
      expect(html).toContain(termFor("rgb.pool", voice, { used: 2, capacity: 64 }));
    });
    speak("technical");
  });

  it("names the running effect and the one on top, with Turn off", async () => {
    await onBoard(glove80Board, (bundle) => {
      const names = bundle.extensionEffectNames;
      const html = draw(bundle, (state) => ({
        lightingExtensionLayers: { ...state.lightingExtensionLayers!, overlay: 1 },
        want: { ...state.want, extensionOverlay: 1 },
      }));
      const effect = source(html, "effect");
      expect(effect).toContain(termFor("rgb.withOverlay", "technical", { effect: names[state(bundle).effect], overlay: names[1] }));
      expect(effect).toContain("Turn off");
    });
  });

  it("says when the effect and the background are off, with nothing to do", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle, (state) => ({ want: { ...state.want, extension: { ...state.want.extension!, value: 0 } } }));
      expect(source(html, "effect")).toContain(">Off<");
      expect(source(html, "effect")).not.toContain("data-remove");
      expect(source(html, "effect")).toContain('data-open-tab="effects"');
      expect(source(html, "background")).toContain(">Off<");
    });
  });

  it("says what the other half shows", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle, (state) => ({ device: { ...state.device, otherHalf: "behind" } }));
      expect(html).toContain(termFor("send.otherHalfBehind", "technical"));
    });
  });

  it("lists only what a keyboard without layer lights or rules has", async () => {
    await onBoard(stub48Board, (bundle) => {
      const html = draw(bundle);
      expect(order(html)).not.toContain("layers");
      expect(order(html)).toContain("background");
    });
  });

  it("hides the style pool line when firmware does not report it, and flags overflow in red", async () => {
    await onBoard({ ...glove80Board, sceneEffectCapacity: undefined }, (bundle) => {
      expect(draw(bundle)).not.toContain("data-light-pool");
    });
    await onBoard({ ...glove80Board, sceneEffectCapacity: 1 }, (bundle) => {
      const html = draw(bundle, (state) => ({
        want: { ...state.want, scenes: [{ layer: 0, led_id: 1, effect: red }, { layer: 0, led_id: 2, effect: blue }] },
      }));
      expect(html).toMatch(/class="[^"]*text-danger[^"]*" data-light-pool/);
      expect(html).toContain(termFor("rgb.pool", "technical", { used: 2, capacity: 1 }));
    });
  });
});

function state(bundle: ConnectedBundle) {
  return initialWorkbenchState(bundle).want.extension!;
}

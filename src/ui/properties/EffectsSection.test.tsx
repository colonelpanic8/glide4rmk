// Layout properties' RGB Effects tab (ADR 0016, 0068) on simulated boards: the
// big Effects switch first, then the firmware's own effects as cards (and those
// of the effect on top), its palettes, what RGB Studio left running, and the
// background under it all.

import { describe, expect, it } from "vitest";
import type { ConnectedBundle, WorkbenchState } from "../../model/workbench-state";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { ortho60Board } from "../../session/mock/ortho60";
import { renderInWorkbench } from "../../test/workbench";
import { initialWorkbenchState } from "../../workbench";
import { openBundle } from "../../workbench/open";
import { EffectsSection } from "./EffectsSection";
import { plain36Board } from "../../session/mock/plain36";
import { speak, VOICES } from "../../test/voices";
import { termFor } from "../terms";
import { PROGRAM_EFFECT } from "../../model/lighting/program-format";

async function onBoard(spec: BoardSpec, run: (bundle: ConnectedBundle) => void): Promise<void> {
  const session = await mockProvider(spec).connect();
  try {
    run(await openBundle(session));
  } finally {
    await session.close();
  }
}

function draw(bundle: ConnectedBundle, state: Partial<WorkbenchState> = {}): string {
  return renderInWorkbench(<EffectsSection />, { bundle, state });
}

const pack = glove80Board.extensionEffects!;
const OVERLAY = termFor("rgb.overlay", "technical");

/** The cards of the gallery under `label`: each effect's name, and whether it is pressed. */
function cards(html: string, label: string): Array<{ name: string; pressed: boolean }> {
  const gallery = html.split('role="group"').find((part) => part.includes(`>${label}</span>`)) ?? "";
  return [...gallery.matchAll(/<button type="button" aria-pressed="(true|false)".*?font-semibold">([^<]*)</g)].map((card) => ({
    name: card[2],
    pressed: card[1] === "true",
  }));
}
const pressed = (html: string, label: string) => cards(html, label).filter((card) => card.pressed).map((card) => card.name);

describe("RGB Effects", () => {
  it("leaves the Lights switch to the RGB Overview (ADR 0068)", async () => {
    await onBoard(glove80Board, (bundle) => {
      expect(draw(bundle)).not.toContain(">Lights</span>");
    });
  });

  it("leads with the Effects switch, naming the effect that runs", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle);
      const running = pack.effects[pack.initial.effect];
      expect(html).toMatch(new RegExp(`role="switch" aria-checked="true".*?>Effects</span><span[^>]*>${running}<`));
      expect(html).not.toContain("<fieldset disabled");
    });
  });

  it("shows a card for each of the firmware's effects, the staged one pressed", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle);
      expect(cards(html, "Effect").map((card) => card.name)).toEqual(pack.effects);
      expect(pressed(html, "Effect")).toEqual([pack.effects[pack.initial.effect]]);
      expect(html).toContain("Palette");
      for (const palette of pack.palettes) expect(html).toContain(`>${palette}</option>`);
      for (const slider of ["Bright", "Speed"]) expect(html).toContain(`>${slider}</span>`);
      // Nothing staged yet: no Apply.
      expect(html).not.toContain("Revert");
    });
  });

  it.each(VOICES)("names the effect on top in either voice (%s)", async (voice) => {
    speak(voice);
    await onBoard(glove80Board, (bundle) => {
      expect(cards(draw(bundle), termFor("rgb.overlay", voice))[0]?.name).toBe("None");
    });
  });

  it("shows the effect on top as its own cards, with None for leaving it empty", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle);
      expect(cards(html, OVERLAY).map((card) => card.name)).toEqual(["None", ...pack.effects]);
      expect(pressed(html, OVERLAY)).toEqual([pack.effects[pack.overlay!]]);
    });
    await onBoard({ ...glove80Board, extensionEffects: { ...pack, overlay: null } }, (bundle) => {
      const html = draw(bundle);
      expect(pressed(html, OVERLAY)).toEqual(["None"]);
      expect(pressed(html, "Effect")).toEqual([pack.effects[pack.initial.effect]]);
    });
  });

  it("has only the effect's cards on firmware without a second slot", async () => {
    await onBoard({ ...glove80Board, extensionEffects: { ...pack, overlay: undefined } }, (bundle) => {
      const html = draw(bundle);
      expect(html).not.toContain(OVERLAY);
      expect(cards(html, "Effect")).toHaveLength(pack.effects.length);
    });
  });

  it("greys out the effect's settings while effects are off", async () => {
    await onBoard(glove80Board, (bundle) => {
      const extension = bundle.lightingExtension!;
      const html = draw(bundle, { lightingExtension: { ...extension, state: { ...extension.state, value: 0 } } });
      expect(html).toMatch(/role="switch" aria-checked="false".*?>Effects<\/span><span[^>]*>Off</);
      expect(html).toContain("<fieldset disabled");
    });
  });

  it("has the background under the effects, and the background alone on a keyboard without the firmware's effects", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(bundle);
      expect(html.indexOf("data-background")).toBeGreaterThan(html.indexOf('role="switch"'));
    });
    await onBoard(ortho60Board, (bundle) => {
      const html = draw(bundle);
      expect(html).not.toContain('role="switch"');
      expect(html).toContain("Background");
      for (const slider of ["Hue", "Saturation", "Value", "Speed"]) expect(html).toContain(`>${slider}</span>`);
    });
  });

  it("is not there on a keyboard without lights", async () => {
    await onBoard(plain36Board, (bundle) => {
      expect(draw(bundle)).toBe("");
    });
  });

  it.each(VOICES)("says when the effect is the one RGB Studio loaded, and whether it waits for Send (%s)", async (voice) => {
    speak(voice);
    const custom = pack.effects.indexOf(PROGRAM_EFFECT);
    if (custom < 0) throw new Error("the simulated Glove80 has no Custom effect");
    await onBoard(glove80Board, (bundle) => {
      const start = initialWorkbenchState(bundle);
      const want = { ...start.want, extension: { ...start.want.extension!, effect: custom } };
      expect(draw(bundle, { want })).not.toContain("data-studio-runs");
      const program = [1, 2, 3];
      const waiting = draw(bundle, { want: { ...want, program }, base: { ...start.base, program: [] } });
      expect(waiting).toContain(termFor("rgb.studioWaits", voice, { bytes: 3 }).replaceAll("'", "&#x27;"));
      const running = draw(bundle, { want: { ...want, program }, base: { ...start.base, program } });
      expect(running).toContain(termFor("rgb.studioRuns", voice, { bytes: 3 }).replaceAll("'", "&#x27;"));
    });
  });
});

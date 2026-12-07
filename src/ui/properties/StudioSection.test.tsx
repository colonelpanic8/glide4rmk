// Layout properties' RGB Studio tab (ADR 0050), in both voices: the pasted
// effect's own settings, then the effect run on the keyboard as a program
// where the firmware runs them, else fitted to a layer's key lights, with the
// missing Custom effect said plainly.

import { describe, expect, it } from "vitest";
import type { ConnectedBundle } from "../../model/workbench-state";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { renderInWorkbench } from "../../test/workbench";
import { speak, VOICES } from "../../test/voices";
import { initialWorkbenchState } from "../../workbench";
import { openBundle } from "../../workbench/open";
import { termFor } from "../terms";
import { StudioSection } from "./StudioSection";

async function draw(spec: BoardSpec): Promise<string> {
  const session = await mockProvider(spec).connect();
  try {
    const bundle: ConnectedBundle = await openBundle(session);
    return renderInWorkbench(<StudioSection />, { bundle, state: initialWorkbenchState(bundle) });
  } finally {
    await session.close();
  }
}

const withoutPrograms: BoardSpec = { ...glove80Board, extensionEffects: { ...glove80Board.extensionEffects!, programs: false } };

describe("RGB Studio", () => {
  for (const voice of VOICES) {
    it(`shows the effect's settings and offers to run it compiled on the keyboard (${voice})`, async () => {
      speak(voice);
      const html = await draw(glove80Board);
      expect(html).toContain("Sweep");
      for (const name of ["speed", "width", "hue"]) expect(html).toContain(`title="${name}"`);
      expect(html).toContain(`>${termFor("studio.program", voice)}<`);
      expect(html).toMatch(new RegExp(`<button type="button"[^>]*>${termFor("studio.run", voice)}</button>`));
      expect(html).not.toContain('aria-disabled="true"');
    });

    it(`says plainly when the firmware has no Custom effect, and offers to turn the effect off (${voice})`, async () => {
      speak(voice);
      const pack = glove80Board.extensionEffects!;
      const html = await draw({ ...glove80Board, extensionEffects: { ...pack, effects: pack.effects.filter((name) => name !== "Custom"), programs: false } });
      expect(html).toContain(termFor("studio.noCustom", voice, { effects: "12 effects" }).replaceAll("'", "&#x27;"));
      expect(html).toContain(`>${termFor("studio.effectOff", voice).replaceAll("'", "&#x27;")}</button>`);
    });

    it(`puts it on a layer where the keyboard runs no programs (${voice})`, async () => {
      speak(voice);
      const html = await draw(withoutPrograms);
      expect(html).not.toContain(`>${termFor("studio.program", voice)}<`);
      expect(html).toContain(`>${termFor("studio.moving", voice)}<`);
      expect(html).toContain(`>${termFor("studio.still", voice)}<`);
      expect(html).toContain('aria-label="Layer"');
    });
  }
});

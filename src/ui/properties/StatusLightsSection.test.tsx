// Layout properties' Status lights tab (ADR 0068) on simulated boards, in both
// voices: the rules you set and the firmware's own lights, read-only.

import { describe, expect, it } from "vitest";
import type { ConnectedBundle } from "../../model/workbench-state";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { stub48Board } from "../../session/mock/stub48";
import { renderInWorkbench } from "../../test/workbench";
import { openBundle } from "../../workbench/open";
import { speak, VOICES } from "../../test/voices";
import { termFor } from "../terms";
import { StatusLightsSection } from "./StatusLightsSection";

async function onBoard(spec: BoardSpec, run: (bundle: ConnectedBundle) => void): Promise<void> {
  const session = await mockProvider(spec).connect();
  try {
    run(await openBundle(session));
  } finally {
    await session.close();
  }
}

const draw = (bundle: ConnectedBundle) => renderInWorkbench(<StatusLightsSection />, { bundle, state: {} });
const html = (text: string) => text.replaceAll("'", "&#x27;");

describe("Status lights", () => {
  it.each(VOICES)("holds the rules you set and the firmware's own lights, which say they cannot change (%s)", async (voice) => {
    speak(voice);
    await onBoard(glove80Board, (bundle) => {
      const page = draw(bundle);
      expect(page).toContain(html(termFor("rgb.statusRules", voice)));
      expect(page).toContain(html(termFor("rules.add", voice)));
      expect(page).toContain(html(termFor("rgb.builtIn", voice)));
      const total = bundle.compiledScenes.length + bundle.conditionalScenes.length;
      expect(total).toBeGreaterThan(0);
      expect(page).toMatch(new RegExp(html(termFor("rgb.builtInLine", voice, { total, active: "\\d+" }))));
    });
  });

  it("is not there on a keyboard without rules or firmware lights", async () => {
    await onBoard(stub48Board, (bundle) => {
      expect(draw(bundle)).toBe("");
    });
  });
});

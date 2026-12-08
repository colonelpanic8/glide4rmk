// @vitest-environment happy-dom
// RGB Effects (ADR 0068) after RGB Studio's Run: the tab says the effect from
// RGB Studio runs, or waits for Send in the draft, and points back to Studio;
// and the background, now in this tab, applies from here.

import { describe, expect, it } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import { memorySession } from "../../session/mock/board";
import { mountWorkbench } from "../../test/mount";
import { compileStudioProgram } from "../../model/lighting/program-compile";
import { defaultParams, parseStudioEffect, STARTER_EFFECT } from "../../model/lighting/studio";
import { lightingStateOf } from "../../model/wanted";
import { termFor } from "../terms";
import { EffectsSection } from "./EffectsSection";
import { usePropertiesTab } from "./store";

const CUSTOM = glove80Board.extensionEffects!.effects.indexOf("Custom");

function program(): number[] {
  const effect = parseStudioEffect(STARTER_EFFECT);
  if ("error" in effect) throw new Error(effect.error);
  const compiled = compileStudioProgram(effect, defaultParams(effect), { loopMs: 0 });
  if ("error" in compiled) throw new Error(compiled.error);
  return [...compiled.bytes];
}

let tab: string | null = null;
function TabProbe() {
  tab = usePropertiesTab();
  return null;
}

describe("RGB Effects after RGB Studio's Run", () => {
  it.each(["live", "draft"] as const)("says what runs, in %s, and opens Studio from it", async (mode) => {
    const page = await mountWorkbench(
      <>
        <EffectsSection />
        <TabProbe />
      </>,
      { board: memorySession(glove80Board, "mock"), mode },
    );
    const bytes = program();
    await page.run(() => page.bench.io.apply("run_effect_program", { program: bytes, effect: CUSTOM }));
    const said = termFor(mode === "live" ? "rgb.studioRuns" : "rgb.studioWaits", "technical", { bytes: bytes.length });
    await page.until(() => page.shows(said), "the Studio line");
    await page.click(page.button(termFor("rgb.openStudio", "technical")));
    expect(tab).toBe("studio");
  });
});

describe("the background in RGB Effects", () => {
  it("is turned on and applied from the tab, on the keyboard", async () => {
    const page = await mountWorkbench(<EffectsSection />, { board: memorySession(glove80Board, "mock"), mode: "live" });
    const box = page.page.querySelector<HTMLInputElement>('[data-background] input[type="checkbox"]')!;
    const was = box.checked;
    await page.click(box);
    const apply = [...page.page.querySelectorAll("[data-background] button")].find((button) => button.textContent?.trim() === termFor("apply.keyboard", "technical"))!;
    await page.click(apply);
    await page.until(() => lightingStateOf(page.state())?.background.enabled === !was, "the background changed");
    expect((await page.bench.session.lighting.state()).background.enabled).toBe(!was);
  });
});

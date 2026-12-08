// @vitest-environment happy-dom
// Every light can be removed (ADR 0068, todo 67): on the simulated Glove80 and
// the Go60, a key is lit by every source the person can set, then each source
// is removed from its own screen, in Live: the layer's lights from Layer lights,
// the status lights from Status lights, the try-out light from the connection
// chip, the effect and the background from RGB Effects. Then "Why is this key
// lit?" lists only what the firmware has built in, and the keyboard reads back
// none of them. (The RGB Overview removes each from its row:
// properties/OverviewSection.click.test.tsx; the key: keymap/WhyLit.click.test.tsx.)

import { describe, expect, it } from "vitest";
import type { LightingEffect } from "../model/lighting-types";
import { newRule } from "../model/lighting/rules";
import { extensionOf, lightingStateOf } from "../model/wanted";
import { memorySession, type BoardSpec } from "../session/mock/board";
import { glove80Board } from "../session/mock/glove80";
import { offlineBoard } from "../session/offline/board";
import { mountWorkbench, type Mounted } from "../test/mount";
import { ConnectionChip } from "./draft/ConnectionChip";
import { DraftKeeper } from "./draft/DraftKeeper";
import { WhyLit } from "./keymap/WhyLit";
import { MessageHost } from "./messages/MessageHost";
import { EffectsSection } from "./properties/EffectsSection";
import { LayerLightsSection } from "./properties/LayerLightsSection";
import { StatusLightsSection } from "./properties/StatusLightsSection";
import { termFor } from "./terms";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const go60 = offlineBoard("go60");
const BOARDS: Array<[string, BoardSpec, number]> = [
  ["Glove80", glove80Board, 34],
  ["Go60", go60, go60.topology!.leds[0].id],
];

const sources = (page: Mounted) => [...page.page.querySelectorAll("[data-key-source]")].map((row) => row.getAttribute("data-key-source"));
const within = (page: Mounted, scope: string, text: string) =>
  [...page.page.querySelectorAll<HTMLElement>(`${scope} button`)].find((button) => button.textContent?.trim() === text)!;

/** The key lit by every source: a status light, a try-out light, a light on layer 0, the effect and the background. */
async function litEverywhere(board: BoardSpec, led: number) {
  const session = memorySession(board, "mock");
  await session.lighting.replaceOverlay([{ led_id: led, effect: red, ttl_ms: undefined }]);
  const page = await mountWorkbench(
    <>
      <DraftKeeper />
      <ConnectionChip />
      <LayerLightsSection />
      <StatusLightsSection />
      <EffectsSection />
      <WhyLit led={led} layer={0} />
      <MessageHost />
    </>,
    { board: session, mode: "live" },
  );
  await page.run(() => page.bench.io.apply("set_rules", { rules: [newRule(led, red)] }));
  await page.run(() => page.bench.io.apply("set_layer_lights", { layer: 0, cells: [{ led, effect: red }] }));
  const lights = lightingStateOf(page.state())!;
  await page.run(() =>
    page.bench.io.setLightingState({ output_enabled: lights.output_enabled, output_brightness: lights.output_brightness, background: { ...lights.background, enabled: true } }),
  );
  const extension = extensionOf(page.state())!;
  if (extension.state.value === 0) await page.run(() => page.bench.io.setExtensionState({ ...extension.state, value: 128 }, []));
  await page.until(() => ["status", "tryOut", "layer", "effect", "background"].every((kind) => sources(page).includes(kind)), "every source on the key");
  return page;
}

describe.each(BOARDS)("every light removed from its own screen, on the %s", (_, board, led) => {
  it("leaves only what the firmware has built in", async () => {
    const page = await litEverywhere(board, led);

    // Layer lights: every layer's lights, cleared from their rows.
    for (;;) {
      const clear = page.page.querySelector('[data-layer-lights] button[data-action="clear"]');
      if (!clear) break;
      await page.click(clear);
      await page.click(page.button("Clear lights"));
      await page.wait(10);
    }
    await page.until(() => page.state().want.scenes.length === 0, "no layer lights");

    // Status lights: each rule removed from the list; Live sends the table once the edits pause.
    while (page.page.querySelector('button[title="Remove this rule"]')) {
      await page.click(page.page.querySelector('button[title="Remove this rule"]')!);
    }
    await page.until(() => page.state().base.runtimeConditionalScenes.length === 0, "no status lights on the keyboard");

    // Tried-out lights: the connection chip's Clear.
    await page.click(within(page, "[data-try-out-left]", "Clear"));
    await page.until(() => Object.keys(page.state().applied).length === 0, "no try-out lights");

    // The effect: RGB Effects' switch, then its Apply.
    await page.click(page.page.querySelector('[role="switch"]')!);
    await page.click(page.button(termFor("apply.keyboard", "technical")));
    await page.until(() => extensionOf(page.state())?.state.value === 0, "the effect off");

    // The background: its box, then its own Apply.
    await page.click(page.page.querySelector('[data-background] input[type="checkbox"]')!);
    await page.click(within(page, "[data-background]", termFor("apply.keyboard", "technical")));
    await page.until(() => lightingStateOf(page.state())?.background.enabled === false, "the background off");

    await page.until(() => sources(page).every((kind) => kind!.startsWith("builtIn")), "only built-in sources on the key");
    const lighting = page.bench.session.lighting;
    expect(await lighting.scenes.readScenes()).toEqual([]);
    expect(await lighting.conditionalScenes.read()).toEqual([]);
    expect(await lighting.readOverlay()).toEqual([]);
    expect((await lighting.extension()).state.value).toBe(0);
    expect((await lighting.state()).background.enabled).toBe(false);
  });
});

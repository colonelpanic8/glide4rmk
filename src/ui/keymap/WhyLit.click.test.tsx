// @vitest-environment happy-dom
// "Why is this key lit?" (ADR 0068, todo 64): the selected key's sources, top
// first, each removed from the key or turned off from its row, on the
// simulated Glove80 and the Go60; built-in lights listed without an action.

import { describe, expect, it } from "vitest";
import type { LightingEffect } from "../../model/lighting-types";
import { newRule } from "../../model/lighting/rules";
import { memorySession, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { offlineBoard } from "../../session/offline/board";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { speak, VOICES } from "../../test/voices";
import { MessageHost } from "../messages/MessageHost";
import { getMessages } from "../messages/store";
import { extensionOf, lightingStateOf } from "../../model/wanted";
import { termFor } from "../terms";
import { WhyLit } from "./WhyLit";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const go60 = offlineBoard("go60");
const BOARDS: Array<[string, BoardSpec, number]> = [
  ["Glove80", glove80Board, 34],
  ["Go60", go60, go60.topology!.leds[0].id],
];

const kinds = (page: Mounted) => [...page.page.querySelectorAll("[data-key-source]")].map((row) => row.getAttribute("data-key-source"));
const remove = (page: Mounted, kind: string) => page.click(page.page.querySelector(`[data-key-source="${kind}"] [data-remove]`)!);
const lastToast = () => getMessages().toasts.at(-1)?.text;

async function open(board: BoardSpec, led: number, mode: "live" | "draft" = "live") {
  const session = memorySession(board, "mock");
  await session.lighting.replaceOverlay([{ led_id: led, effect: red, ttl_ms: undefined }]);
  const page = await mountWorkbench(
    <>
      <WhyLit led={led} layer={0} />
      <MessageHost />
    </>,
    { board: session, mode },
  );
  await page.run(() => page.bench.io.apply("set_rules", { rules: [newRule(led, red)] }));
  await page.run(() => page.bench.io.apply("set_layer_lights", { layer: 0, cells: [{ led, effect: red }] }));
  const lights = lightingStateOf(page.state())!;
  await page.run(() =>
    page.bench.io.setLightingState({ output_enabled: lights.output_enabled, output_brightness: lights.output_brightness, background: { ...lights.background, enabled: true } }),
  );
  await page.until(() => kinds(page).includes("background") && kinds(page).includes("tryOut"), "every source listed");
  return page;
}

describe.each(BOARDS)("why the key is lit, on the %s", (_, board, led) => {
  it("lists the key's sources top first, and removes each from its row", async () => {
    const page = await open(board, led);
    const listed = kinds(page);
    const effect = extensionOf(page.state()) !== null && extensionOf(page.state())!.state.value > 0;
    expect(listed.filter((kind) => !kind!.startsWith("builtIn"))).toEqual(["status", "tryOut", "layer", ...(effect ? ["effect"] : []), "background"]);

    await remove(page, "status");
    await page.until(() => !kinds(page).includes("status"), "the status light gone");
    expect(page.state().want.runtimeConditionalScenes.some((rule) => rule.cell.led_id === led)).toBe(false);
    expect(lastToast()).toBe(termFor("rgb.keyCleared", "technical", { what: termFor("rgb.status", "technical"), where: "on the keyboard" }));

    await remove(page, "tryOut");
    await page.until(() => !kinds(page).includes("tryOut"), "the try-out light gone");
    expect((await page.bench.session.lighting.readOverlay()).some((cell) => cell.led_id === led)).toBe(false);

    await remove(page, "layer");
    await page.until(() => !kinds(page).includes("layer"), "the layer light gone");
    expect((await page.bench.session.lighting.scenes.readScenes()).some((cell) => cell.layer === 0 && cell.led_id === led)).toBe(false);

    if (effect) {
      await remove(page, "effect");
      await page.until(() => !kinds(page).includes("effect"), "the effect off");
    }
    await remove(page, "background");
    await page.until(() => !kinds(page).includes("background"), "the background off");
    expect((await page.bench.session.lighting.state()).background.enabled).toBe(false);
  });

  it("says a removal from the layer waits in the draft", async () => {
    const page = await open(board, led, "draft");
    await remove(page, "layer");
    await page.until(() => !kinds(page).includes("layer"), "the layer light gone from what you want");
    expect(lastToast()).toContain("in the draft: press Send");
  });
});

describe("why the key is lit, in words", () => {
  it.each(VOICES)("says so when nothing lights the key (%s)", async (voice) => {
    speak(voice);
    const page = await mountWorkbench(<WhyLit led={9999} layer={0} />, { board: glove80Board, mode: "draft" });
    expect(page.shows(termFor("rgb.why", voice))).toBe(true);
    // The simulated Glove80's effect and background light every key, so only a key past its LEDs is dark.
    expect(kinds(page).every((kind) => kind === "effect" || kind === "background")).toBe(true);
  });

  it("lists the firmware's own lights with no action", async () => {
    speak("friendly");
    const page = await mountWorkbench(<WhyLit led={0} layer={0} />, { board: glove80Board, mode: "draft" });
    const builtIn = [...page.page.querySelectorAll('[data-key-source^="builtIn"]')];
    for (const row of builtIn) expect(row.querySelector("[data-remove]")).toBeNull();
  });
});

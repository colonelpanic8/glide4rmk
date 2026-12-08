// @vitest-environment happy-dom
// The RGB Overview (ADR 0068): each light source it lists can be removed or
// turned off from its row, on the simulated Glove80 and the Go60, and the
// message says where the change went.

import { describe, expect, it } from "vitest";
import type { LightingEffect } from "../../model/lighting-types";
import { newRule } from "../../model/lighting/rules";
import { memorySession, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { offlineBoard } from "../../session/offline/board";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { MessageHost } from "../messages/MessageHost";
import { getMessages } from "../messages/store";
import { extensionOf, lightingStateOf } from "../../model/wanted";
import { termFor } from "../terms";
import { OverviewSection } from "./OverviewSection";
import { usePropertiesTab } from "./store";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const go60 = offlineBoard("go60");
const BOARDS: Array<[string, BoardSpec, number]> = [
  ["Glove80", glove80Board, 34],
  ["Go60", go60, go60.topology!.leds[0].id],
];

const row = (page: Mounted, id: string) => page.page.querySelector(`[data-source="${id}"]`);
const rowButton = (page: Mounted, id: string) => row(page, id)?.querySelector("button[data-remove]") ?? null;
const lastToast = () => getMessages().toasts.at(-1)?.text;

async function open(board: BoardSpec, mode: "live" | "draft", overlay?: number) {
  const session = memorySession(board, "mock");
  if (overlay !== undefined) await session.lighting.replaceOverlay([{ led_id: overlay, effect: red, ttl_ms: undefined }]);
  return mountWorkbench(
    <>
      <OverviewSection />
      <MessageHost />
    </>,
    { board: session, mode },
  );
}

/** Clicks the row's action, and the confirm button when it asks. */
async function remove(page: Mounted, id: string, confirm?: string) {
  await page.click(rowButton(page, id)!);
  if (confirm) await page.click(page.button(confirm));
}

describe.each(BOARDS)("the RGB Overview on the %s", (_, board, led) => {
  it("clears every layer's lights after asking, on the keyboard", async () => {
    const page = await open(board, "live");
    await page.run(() => page.bench.io.apply("set_layer_lights", { layer: 0, cells: [{ led, effect: red }] }));
    await page.until(() => rowButton(page, "layers") !== null, "the layer lights listed");
    await remove(page, "layers", "Clear lights");
    await page.until(() => page.state().want.scenes.length === 0, "the cells gone");
    expect(await page.bench.session.lighting.scenes.readScenes()).toEqual([]);
    expect(rowButton(page, "layers")).toBeNull();
    expect(lastToast()).toBe(termFor("rgb.cleared", "technical", { what: termFor("rgb.layers", "technical"), where: "on the keyboard" }));
  });

  it("removes the status lights after asking", async () => {
    const page = await open(board, "live");
    await page.run(() => page.bench.io.apply("set_rules", { rules: [newRule(led, red)] }));
    await page.until(() => rowButton(page, "status") !== null, "the rule listed");
    await remove(page, "status", "Remove");
    await page.until(() => page.state().want.runtimeConditionalScenes.length === 0, "the rules gone");
    expect(await page.bench.session.lighting.conditionalScenes.read()).toEqual([]);
  });

  it("clears tried-out lights left on the keyboard", async () => {
    const page = await open(board, "live", led);
    await page.until(() => rowButton(page, "tryOut") !== null, "the overlay listed");
    await remove(page, "tryOut");
    await page.until(() => rowButton(page, "tryOut") === null, "the overlay cleared");
    expect(await page.bench.session.lighting.readOverlay()).toEqual([]);
  });

  it("turns the effect off and keeps it chosen", async () => {
    const page = await open(board, "live");
    const before = extensionOf(page.state());
    if (!before || before.state.value === 0) return;
    await remove(page, "effect");
    await page.until(() => extensionOf(page.state())?.state.value === 0, "the effect off");
    expect(extensionOf(page.state())?.state.effect).toBe(before.state.effect);
    expect(rowButton(page, "effect")).toBeNull();
  });

  it("turns the background off", async () => {
    const page = await open(board, "live");
    const lights = lightingStateOf(page.state())!;
    await page.run(() => page.bench.io.setLightingState({ output_enabled: lights.output_enabled, output_brightness: lights.output_brightness, background: { ...lights.background, enabled: true } }));
    await page.until(() => rowButton(page, "background") !== null, "the background listed");
    await remove(page, "background");
    await page.until(() => lightingStateOf(page.state())?.background.enabled === false, "the background off");
    expect((await page.bench.session.lighting.state()).background.enabled).toBe(false);
  });

  it("says a layer clear waits in the draft", async () => {
    const page = await open(board, "draft");
    await page.run(() => page.bench.io.apply("set_layer_lights", { layer: 0, cells: [{ led, effect: red }] }));
    await page.until(() => rowButton(page, "layers") !== null, "the layer lights listed");
    await remove(page, "layers", "Clear lights");
    await page.until(() => page.state().want.scenes.length === 0, "the cells gone from what you want");
    expect(lastToast()).toContain("in the draft: press Send");
  });
});

describe("the RGB Overview's rows", () => {
  it("open the tab that holds their source", async () => {
    let tab: string | null = null;
    function TabProbe() {
      tab = usePropertiesTab();
      return null;
    }
    const page = await mountWorkbench(
      <>
        <OverviewSection />
        <TabProbe />
      </>,
      { board: memorySession(glove80Board, "mock"), mode: "draft" },
    );
    await page.click(page.page.querySelector('[data-source="layers"] [data-open-tab]')!);
    expect(tab).toBe("layers");
  });
});

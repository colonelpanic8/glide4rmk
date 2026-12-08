// @vitest-environment happy-dom
// The Status lights tab (ADR 0068): a status light removed from its list on
// the simulated Glove80 and the Go60, and the Overview's Status lights row
// opening this tab.

import { describe, expect, it } from "vitest";
import type { LightingEffect } from "../../model/lighting-types";
import { newRule } from "../../model/lighting/rules";
import { memorySession, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { offlineBoard } from "../../session/offline/board";
import { mountWorkbench } from "../../test/mount";
import { OverviewSection } from "./OverviewSection";
import { StatusLightsSection } from "./StatusLightsSection";
import { usePropertiesTab } from "./store";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const go60 = offlineBoard("go60");
const BOARDS: Array<[string, BoardSpec, number]> = [
  ["Glove80", glove80Board, 34],
  ["Go60", go60, go60.topology!.leds[0].id],
];

let tab: string | null = null;
function TabProbe() {
  tab = usePropertiesTab();
  return null;
}

describe.each(BOARDS)("Status lights on the %s", (_, board, led) => {
  it("removes a status light from its list, in the draft", async () => {
    const page = await mountWorkbench(<StatusLightsSection />, { board: memorySession(board, "mock"), mode: "draft" });
    await page.run(() => page.bench.io.apply("set_rules", { rules: [newRule(led, red)] }));
    await page.until(() => page.page.querySelector('button[title="Remove this rule"]') !== null, "the rule listed");
    await page.click(page.page.querySelector('button[title="Remove this rule"]')!);
    expect(page.state().want.runtimeConditionalScenes).toEqual([]);
  });

  it("is opened from the Overview's Status lights row", async () => {
    const page = await mountWorkbench(
      <>
        <OverviewSection />
        <TabProbe />
      </>,
      { board: memorySession(board, "mock"), mode: "draft" },
    );
    await page.click(page.page.querySelector('[data-source="status"] [data-open-tab]')!);
    expect(tab).toBe("status");
  });
});

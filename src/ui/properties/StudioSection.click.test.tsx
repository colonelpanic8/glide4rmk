// @vitest-environment happy-dom
// RGB Studio on the simulated boards (ADR 0050). Run on the keyboard: in Live it
// is compiled, loaded and selected as the Custom effect at once; in Draft it
// waits for Send. Put on a layer: in Draft it says the lights are in the draft
// and Send stores them; in Live it says what was sent, and under Put what it
// changed, with the way to Layer lights. A board without layer lights offers
// neither. Firmware without the Custom effect is said to lack it, with a way to
// turn the running effect off that keeps the effect on top.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { isDisabled, mountWorkbench, type MountOptions } from "../../test/mount";
import { termFor } from "../terms";
import { MessageHost } from "../messages/MessageHost";
import { StudioSection } from "./StudioSection";
import { effectProgramOf, extensionLayersOf, extensionOf } from "../../model/wanted";
import { usePropertiesTab } from "./store";
import { offlineBoard } from "../../session/offline/board";
import { renderStudio } from "../../model/lighting/studio";
import type { StudioJob } from "../lighting/studio.worker";

// happy-dom runs no workers: the effect is drawn in the test's own thread.
vi.mock("../lighting/studioRunner", () => ({
  renderInWorker: async (job: StudioJob) => renderStudio(job.effect, job.params, job.keys, job.times),
}));

const CUSTOM = glove80Board.extensionEffects!.effects.indexOf("Custom");
/** A Glove80 whose firmware runs no effect programs: Studio puts effects on a layer. */
const withoutPrograms: BoardSpec = { ...glove80Board, extensionEffects: { ...glove80Board.extensionEffects!, programs: false } };

let tab: string | null = null;
function TabProbe() {
  tab = usePropertiesTab();
  return null;
}

const open = (options: MountOptions) =>
  mountWorkbench(
    <>
      <StudioSection />
      <MessageHost />
      <TabProbe />
    </>,
    options,
  );

describe("RGB Studio's Run on the keyboard", () => {
  it("in Live: loads the compiled effect and selects Custom", async () => {
    const page = await open({ board: glove80Board, mode: "live" });
    await page.click(page.button(termFor("studio.run", "technical")));
    await page.until(() => (page.state().base.program?.length ?? 0) > 0, "the program loaded");
    const { session } = page.bench;
    expect(await session.lighting.readProgram()).toEqual(page.state().base.program);
    expect((await session.lighting.extension()).state.effect).toBe(CUSTOM);
    await page.until(() => page.shows(termFor("studio.ran", "technical", { effect: "Sweep" })), "the note that it runs");
  });

  it("in Draft: waits for Send", async () => {
    const page = await open({ board: glove80Board, mode: "draft" });
    await page.click(page.button(termFor("studio.run", "technical")));
    await page.until(() => (effectProgramOf(page.state())?.length ?? 0) > 0, "the program drafted");
    expect(await page.bench.session.lighting.readProgram()).toEqual([]);
    await page.until(() => page.shows(termFor("studio.ranDraft", "technical", { effect: "Sweep" })), "the note that it waits");
  });
});

describe("RGB Studio's Put on a layer", () => {
  // The preview's clock would redraw the board on every animation frame; it is not what is tested.
  beforeEach(() => void vi.stubGlobal("requestAnimationFrame", () => 0));
  afterEach(() => void vi.unstubAllGlobals());

  /** Puts the effect on the layer on show once it is drawn: that layer's name, how many cells it lit, and what it said of those it replaced. */
  async function put(page: Awaited<ReturnType<typeof open>>): Promise<{ layer: string; count: number; replaced: string }> {
    const shown = page.state().uiLayer;
    const had = page.state().want.scenes.filter((cell) => cell.layer === shown).length;
    const replaced = had > 0 ? termFor("studio.putReplaced", "technical", { count: had }) : "";
    // Where the keyboard runs programs too, Studio starts on Run: pick Breathe cells.
    if (!page.shows("Put on ")) await page.click(page.button(termFor("studio.moving", "technical")));
    const button = () => page.button("Put on ");
    await page.until(() => button().getAttribute("aria-disabled") !== "true", "the effect drawn");
    const layer = (button().textContent ?? "").replace("Put on ", "");
    const before = page.state().want.scenes;
    await page.click(button());
    await page.until(() => page.state().want.scenes !== before, "the lights in what you want");
    return { layer, count: page.state().want.scenes.filter((cell) => cell.layer === shown).length, replaced };
  }

  for (const [name, board] of [
    ["the Glove80", { board: withoutPrograms }],
    ["the Go60 file", { fixture: "go60-magic" }],
  ] as const) {
    it(`in Draft on ${name}: says the lights are in the draft and Send stores them`, async () => {
      const page = await open({ ...board, mode: "draft" });
      const before = await page.bench.session.lighting.scenes.readScenes();
      const { layer, count, replaced } = await put(page);
      await page.until(() => page.shows(termFor("studio.putDraft", "technical", { effect: "Sweep", layer, count, replaced })), "the note to press Send");
      expect(await page.bench.session.lighting.scenes.readScenes()).toEqual(before);
    });

    it(`in Live on ${name}: says what was sent`, async () => {
      const page = await open({ ...board, mode: "live" });
      const { layer, count, replaced } = await put(page);
      await page.until(() => page.shows(termFor("studio.put", "technical", { effect: "Sweep", layer, count, replaced })), "the note of what was sent");
      // It stays under Put, with the way to Layer lights.
      const line = page.page.querySelector("[data-put-done]")!;
      expect(line.textContent).toContain(termFor("studio.put", "technical", { effect: "Sweep", layer, count, replaced }));
      await page.click(line.querySelector("button")!);
      expect(tab).toBe("layers");
      const stored = await page.bench.session.lighting.scenes.readScenes();
      expect(stored.filter((cell) => cell.layer === page.state().uiLayer)).toHaveLength(count);
    });
  }

  it("counts the cells all layers would use, and will not put more than the keyboard holds", async () => {
    const page = await open({ board: { ...withoutPrograms, sceneCapacity: 60 }, mode: "draft" });
    const over = termFor("lighting.budgetOverWith", "technical", { used: 80, capacity: 60, layers: "Lower (80)", over: 20 });
    await page.until(() => page.shows(over), "the budget drawn");
    expect(over.startsWith("This doesn't fit: 80 of 60 scene cells with this")).toBe(true);
    expect(isDisabled(page.button("Put on "))).toBe(true);
  });

  it("says how many cells all layers use with the effect, and which", async () => {
    const page = await open({ board: withoutPrograms, mode: "draft" });
    await page.until(() => page.shows(termFor("lighting.budgetWith", "technical", { used: 80, capacity: 160 })), "the budget drawn");
    expect(page.shows(": Lower (80)")).toBe(true);
    expect(isDisabled(page.button("Put on "))).toBe(false);
  });

  it("refuses Put when the effect needs more distinct lights than the keyboard's style pool holds", async () => {
    const page = await open({ board: { ...withoutPrograms, sceneEffectCapacity: 4 }, mode: "draft" });
    await page.until(
      () => page.page.querySelector("[data-scene-budget]")?.className.includes("text-danger") ?? false,
      "the style-pool overflow shown",
    );
    expect(page.shows("of 4 scene styles with this")).toBe(true);
    expect(isDisabled(page.button("Put on "))).toBe(true);
  });

  for (const [name, options] of [
    ["the plain 36", { board: plain36Board }],
    ["a Glove80 file without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ] as const) {
    it(`is not offered on ${name}`, async () => {
      const page = await open({ ...options, mode: "draft" } as MountOptions);
      expect(() => page.button("Put on ")).toThrow();
      expect(page.shows(termFor("studio.run", "technical"))).toBe(false);
    });
  }
});

describe("RGB Studio on firmware without the Custom effect", () => {
  beforeEach(() => void vi.stubGlobal("requestAnimationFrame", () => 0));
  afterEach(() => void vi.unstubAllGlobals());

  const pack = glove80Board.extensionEffects!;
  /** The build the RGB scheme report tested: twelve effects, no Custom, no programs. */
  const withoutCustom: BoardSpec = { ...glove80Board, extensionEffects: { ...pack, effects: pack.effects.filter((name) => name !== "Custom"), programs: false } };
  const go60WithoutCustom: BoardSpec = { ...offlineBoard("go60"), extensionEffects: withoutCustom.extensionEffects };
  const said = termFor("studio.noCustom", "technical", { effects: "12 effects" });

  for (const [name, board] of [
    ["the Glove80", withoutCustom],
    ["the Go60", go60WithoutCustom],
  ] as const) {
    it(`says so where Run would be, and turns the effect off in the draft, on ${name}`, async () => {
      const page = await open({ board, mode: "draft" });
      expect(page.shows(said)).toBe(true);
      expect(page.shows(termFor("studio.run", "technical"))).toBe(false);
      await page.click(page.button(termFor("studio.effectOff", "technical")));
      await page.until(() => extensionOf(page.state())?.state.value === 0, "the effect off in what you want");
      expect((await page.bench.session.lighting.extension()).state.value).toBeGreaterThan(0);
      expect(page.shows(termFor("studio.effectOffDraft", "technical"))).toBe(true);
      expect(() => page.button(termFor("studio.effectOff", "technical"))).toThrow();
    });
  }

  it("keeps the effect on top when it turns the effect off", async () => {
    const page = await open({ board: withoutCustom, mode: "live" });
    const overlay = extensionLayersOf(page.state())?.overlay;
    expect(overlay).not.toBeUndefined();
    await page.click(page.button(termFor("studio.effectOff", "technical")));
    await page.until(() => page.state().base.extension?.value === 0, "the effect off on the keyboard");
    expect(extensionLayersOf(page.state())?.overlay).toBe(overlay);
    expect((await page.bench.session.lighting.extensionLayers()).overlay).toBe(overlay);
  });

  it("in Live: turns the keyboard's effect off", async () => {
    const page = await open({ board: withoutCustom, mode: "live" });
    await page.click(page.button(termFor("studio.effectOff", "technical")));
    await page.until(() => page.state().base.extension?.value === 0, "the effect off on the keyboard");
    expect((await page.bench.session.lighting.extension()).state.value).toBe(0);
    expect(page.shows(termFor("studio.effectOffDone", "technical"))).toBe(true);
  });

  it("says nothing of it where the keyboard has Custom", async () => {
    const page = await open({ board: glove80Board, mode: "draft" });
    expect(page.page.querySelector("[data-no-custom-effect]")).toBeNull();
  });
});

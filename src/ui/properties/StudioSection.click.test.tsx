// @vitest-environment happy-dom
// RGB Studio on the simulated boards (ADR 0050). Run on the keyboard: in Live it
// is compiled, loaded and selected as the Custom effect at once; in Draft it
// waits for Send. Put on a layer: in Draft it says the lights are in the draft
// and Send stores them; in Live it says what was sent. A board without layer
// lights offers neither.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { isDisabled, mountWorkbench, type MountOptions } from "../../test/mount";
import { termFor } from "../terms";
import { MessageHost } from "../messages/MessageHost";
import { StudioSection } from "./StudioSection";
import { effectProgramOf } from "../../model/wanted";
import { renderStudio } from "../../model/lighting/studio";
import type { StudioJob } from "../lighting/studio.worker";

// happy-dom runs no workers: the effect is drawn in the test's own thread.
vi.mock("../lighting/studioRunner", () => ({
  renderInWorker: async (job: StudioJob) => renderStudio(job.effect, job.params, job.keys, job.times),
}));

const CUSTOM = glove80Board.extensionEffects!.effects.indexOf("Custom");
/** A Glove80 whose firmware runs no effect programs: Studio puts effects on a layer. */
const withoutPrograms: BoardSpec = { ...glove80Board, extensionEffects: { ...glove80Board.extensionEffects!, programs: false } };

const open = (options: MountOptions) =>
  mountWorkbench(
    <>
      <StudioSection />
      <MessageHost />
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

  /** Puts the effect on the layer on show once it is drawn: that layer's name and how many cells it lit. */
  async function put(page: Awaited<ReturnType<typeof open>>): Promise<{ layer: string; count: number }> {
    const shown = page.state().uiLayer;
    // Where the keyboard runs programs too, Studio starts on Run: pick Breathe cells.
    if (!page.shows("Put on ")) await page.click(page.button(termFor("studio.moving", "technical")));
    const button = () => page.button("Put on ");
    await page.until(() => button().getAttribute("aria-disabled") !== "true", "the effect drawn");
    const layer = (button().textContent ?? "").replace("Put on ", "");
    const before = page.state().want.scenes;
    await page.click(button());
    await page.until(() => page.state().want.scenes !== before, "the lights in what you want");
    return { layer, count: page.state().want.scenes.filter((cell) => cell.layer === shown).length };
  }

  for (const [name, board] of [
    ["the Glove80", { board: withoutPrograms }],
    ["the Go60 file", { fixture: "go60-magic" }],
  ] as const) {
    it(`in Draft on ${name}: says the lights are in the draft and Send stores them`, async () => {
      const page = await open({ ...board, mode: "draft" });
      const before = await page.bench.session.lighting.scenes.readScenes();
      const { layer, count } = await put(page);
      await page.until(() => page.shows(termFor("studio.putDraft", "technical", { effect: "Sweep", layer, count })), "the note to press Send");
      expect(await page.bench.session.lighting.scenes.readScenes()).toEqual(before);
    });

    it(`in Live on ${name}: says what was sent`, async () => {
      const page = await open({ ...board, mode: "live" });
      const { layer, count } = await put(page);
      await page.until(() => page.shows(termFor("studio.put", "technical", { effect: "Sweep", layer, count })), "the note of what was sent");
      const stored = await page.bench.session.lighting.scenes.readScenes();
      expect(stored.filter((cell) => cell.layer === page.state().uiLayer)).toHaveLength(count);
    });
  }

  it("counts the cells all layers would use, and will not put more than the keyboard holds", async () => {
    const page = await open({ board: { ...withoutPrograms, sceneCapacity: 60 }, mode: "draft" });
    await page.until(() => page.shows("This layout needs 80 scene cells; the keyboard holds 60"), "the budget drawn");
    expect(isDisabled(page.button("Put on "))).toBe(true);
    expect(page.shows("They are used by Lower (80). Clear a layer's lights, or light fewer keys, to free 20.")).toBe(true);
  });

  it("says how many cells all layers use with the effect, and which", async () => {
    const page = await open({ board: withoutPrograms, mode: "draft" });
    await page.until(() => page.shows(termFor("lighting.budgetWith", "technical", { used: 80, capacity: 160 })), "the budget drawn");
    expect(page.shows(": Lower (80)")).toBe(true);
    expect(isDisabled(page.button("Put on "))).toBe(false);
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

// @vitest-environment happy-dom
// Running an RGB Studio effect on the simulated Glove80 (ADR 0050): in Live it
// is compiled, loaded and selected as the Custom effect at once; in Draft it
// waits for Send.

import { describe, expect, it } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench } from "../../test/mount";
import { termFor } from "../terms";
import { MessageHost } from "../messages/MessageHost";
import { StudioSection } from "./StudioSection";
import { effectProgramOf } from "../../model/wanted";

const CUSTOM = glove80Board.extensionEffects!.effects.indexOf("Custom");

const open = (mode: "live" | "draft") =>
  mountWorkbench(
    <>
      <StudioSection />
      <MessageHost />
    </>,
    { board: glove80Board, mode },
  );

describe("RGB Studio's Run on the keyboard", () => {
  it("in Live: loads the compiled effect and selects Custom", async () => {
    const page = await open("live");
    await page.click(page.button(termFor("studio.run", "technical")));
    await page.until(() => (page.state().base.program?.length ?? 0) > 0, "the program loaded");
    const { session } = page.bench;
    expect(await session.lighting.readProgram()).toEqual(page.state().base.program);
    expect((await session.lighting.extension()).state.effect).toBe(CUSTOM);
    await page.until(() => page.shows(termFor("studio.ran", "technical", { effect: "Sweep" })), "the note that it runs");
  });

  it("in Draft: waits for Send", async () => {
    const page = await open("draft");
    await page.click(page.button(termFor("studio.run", "technical")));
    await page.until(() => (effectProgramOf(page.state())?.length ?? 0) > 0, "the program drafted");
    expect(await page.bench.session.lighting.readProgram()).toEqual([]);
    await page.until(() => page.shows(termFor("studio.ranDraft", "technical", { effect: "Sweep" })), "the note that it waits");
  });
});

// @vitest-environment happy-dom
// Every Apply says where it writes (todo 66): the lights' Apply bars (the RGB
// Overview's, the background's, the effects') and the others (a behavior,
// key timing, a colour everywhere) name the keyboard, the draft or the layout,
// as the change will go.

import { afterEach, describe, expect, it } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench, type MountOptions } from "../../test/mount";
import { PREFERENCES } from "../preferences";
import { termFor } from "../terms";
import { useApplyLabel } from "./useApplyLabel";
import { LightsPanel } from "../lighting/LightsPanel";

function Labels() {
  return (
    <>
      <span data-controls>{useApplyLabel("controls")}</span>
      <span data-stored>{useApplyLabel("stored")}</span>
    </>
  );
}

async function labels(options: MountOptions) {
  const page = await mountWorkbench(<Labels />, options);
  return {
    controls: page.page.querySelector("[data-controls]")?.textContent,
    stored: page.page.querySelector("[data-stored]")?.textContent,
  };
}

const keyboard = termFor("apply.keyboard", "technical");
const draft = termFor("apply.draft", "technical");

describe("what Apply says", () => {
  afterEach(() => PREFERENCES.realtimeLighting.set(true));

  it("in Live: the keyboard, for everything", async () => {
    expect(await labels({ board: glove80Board, mode: "live" })).toEqual({ controls: keyboard, stored: keyboard });
  });

  it("in Draft: the draft, but the lights go to the keyboard while RGB Apply is on", async () => {
    expect(await labels({ board: glove80Board, mode: "draft" })).toEqual({ controls: keyboard, stored: draft });
    PREFERENCES.realtimeLighting.set(false);
    expect(await labels({ board: glove80Board, mode: "draft" })).toEqual({ controls: draft, stored: draft });
  });

  it("in a file: the layout", async () => {
    const layout = termFor("apply.layout", "technical");
    expect(await labels({ fixture: "plain", mode: "draft" })).toEqual({ controls: layout, stored: layout });
  });

  it("on the Lights bar once something is staged", async () => {
    PREFERENCES.realtimeLighting.set(false);
    const page = await mountWorkbench(<LightsPanel />, { board: glove80Board, mode: "draft" });
    await page.click(page.page.querySelector('[role="switch"]')!);
    expect(page.button(draft)).toBeTruthy();
  });
});

// @vitest-environment happy-dom
// Try-out lights left on the keyboard sit over the stored lights, where Clear
// on a layer cannot reach them. On connect the chip says so, and its Clear
// takes them off without turning Try out on; closing the window clears them
// too. On the Glove80 and the Go60; a file and a board without lights say nothing.

import { describe, expect, it } from "vitest";
import type { LightingEffect } from "../../model/lighting-types";
import { memorySession, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { offlineBoard } from "../../session/offline/board";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { speak, VOICES } from "../../test/voices";
import { lightView } from "../keymap/lightView";
import { termFor } from "../terms";
import { ConnectionChip } from "./ConnectionChip";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const pill = (page: Mounted) => page.page.querySelector("[data-try-out-left]");

const go60 = offlineBoard("go60");
const BOARDS: Array<[string, BoardSpec, number]> = [
  ["Glove80", glove80Board, 34],
  ["Go60", go60, go60.topology!.leds[0].id],
];

/** A keyboard that still shows a try-out light from an earlier visit. */
async function leftOn(board: BoardSpec, led: number) {
  const session = memorySession(board, "mock");
  await session.lighting.replaceOverlay([{ led_id: led, effect: red, ttl_ms: undefined }]);
  return session;
}

describe.each(BOARDS)("try-out lights left on the %s", (_, board, led) => {
  it.each(VOICES)("are named by the chip (%s)", async (voice) => {
    speak(voice);
    const page = await mountWorkbench(<ConnectionChip />, { board: await leftOn(board, led), mode: "draft" });
    expect(pill(page)).not.toBeNull();
    expect(page.shows(termFor("tryOut.leftover", voice))).toBe(true);
    expect(pill(page)?.getAttribute("title")).toBe(termFor("tryOut.leftoverWhy", voice));
    speak("technical");
  });

  it("go with Clear, without turning Try out on", async () => {
    const page = await mountWorkbench(<ConnectionChip />, { board: await leftOn(board, led), mode: "draft" });
    await page.click(page.button("Clear"));
    await page.until(() => pill(page) === null, "the note gone");
    expect(await page.bench.session.lighting.readOverlay()).toEqual([]);
    expect(lightView.get().tryingOut).toBe(false);
  });

  it("go when the window closes", async () => {
    const page = await mountWorkbench(<ConnectionChip />, { board: await leftOn(board, led), mode: "live" });
    await page.run(() => window.dispatchEvent(new Event("pagehide")));
    await page.until(() => pill(page) === null, "the lights cleared");
    expect(await page.bench.session.lighting.readOverlay()).toEqual([]);
  });

  it("are not named while Try out is on: they are the ones being tried", async () => {
    lightView.setTryingOut(true);
    const page = await mountWorkbench(<ConnectionChip />, { board: await leftOn(board, led), mode: "draft" });
    expect(pill(page)).toBeNull();
    lightView.setTryingOut(false);
  });
});

describe("without try-out lights", () => {
  it("says nothing on a keyboard that shows none", async () => {
    const page = await mountWorkbench(<ConnectionChip />, { board: glove80Board, mode: "draft" });
    expect(pill(page)).toBeNull();
  });

  it.each([["the plain 36 (no RGB)", { board: plain36Board }], ["a file", { fixture: "plain" as const }]])(
    "says nothing on %s",
    async (_, on) => {
      const page = await mountWorkbench(<ConnectionChip />, { ...on, mode: "draft" });
      expect(pill(page)).toBeNull();
    },
  );
});

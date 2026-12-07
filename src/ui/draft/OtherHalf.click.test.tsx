// @vitest-environment happy-dom
// After Send writes lights to a split keyboard, the chip says when the other
// half did not take them, as the keyboard reports it (its replication status),
// on the Glove80 and on the Go60; Check again asks once more.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LightingEffect } from "../../model/lighting-types";
import type { BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { offlineBoard } from "../../session/offline/board";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { speak, VOICES } from "../../test/voices";
import { termFor } from "../terms";
import { ConnectionChip } from "./ConnectionChip";

const red: LightingEffect = { Solid: { color: { r: 200, g: 0, b: 0 } } };
const pill = (page: Mounted) => page.page.querySelector("[data-other-half]");

async function sendALight(page: Mounted, led: number) {
  await page.dispatch({ type: "paint", cells: [{ led_id: led, effect: red, ttl_ms: undefined }], layer: 0 });
  await page.click(page.button("Review & send"));
  await page.click(page.button("Send 1 change"));
  await page.until(() => page.shows("Up to date"), "the send");
}

// The other half is asked a few times while it settles, on a fake clock.
beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => vi.useRealTimers());

// The Go60 has no simulated keyboard of its own: its board, as a file opens
// it, stands in, with a keyboard's other half.
const go60 = offlineBoard("go60");
const BOARDS: Array<[string, BoardSpec, number]> = [
  ["Glove80", glove80Board, 34],
  ["Go60", go60, go60.topology!.leds[0].id],
];

describe.each(BOARDS)("the other half after Send, on the %s", (_, board, led) => {
  it("says nothing when the other half took the lights", async () => {
    const page = await mountWorkbench(<ConnectionChip />, { board: { ...board, otherHalf: "current" }, mode: "draft" });
    await sendALight(page, led);
    await page.wait(5000);
    expect(page.state().device.otherHalf).toBe("current");
    expect(pill(page)).toBeNull();
  });

  it.each(VOICES)("says the other half kept its old lights, in one voice (%s)", async (voice) => {
    speak(voice);
    const page = await mountWorkbench(<ConnectionChip />, { board: { ...board, otherHalf: "behind" }, mode: "draft" });
    await sendALight(page, led);
    await page.until(() => pill(page) !== null, "the other half asked about", 6000);
    expect(page.shows(termFor("send.otherHalfBehind", voice))).toBe(true);
    expect(pill(page)?.getAttribute("title")).toBe(termFor("send.otherHalfBehindWhy", voice));
    speak("technical");
  });

  it("says when the other half is not linked", async () => {
    const page = await mountWorkbench(<ConnectionChip />, { board: { ...board, otherHalf: "unlinked" }, mode: "draft" });
    await sendALight(page, led);
    await page.until(() => pill(page) !== null, "the other half asked about", 6000);
    expect(page.shows(termFor("send.otherHalfUnlinked", "technical"))).toBe(true);
  });

  it("asks again, and the note goes once the other half has the lights", async () => {
    const page = await mountWorkbench(<ConnectionChip />, { board: { ...board, otherHalf: "behind" }, mode: "draft" });
    await sendALight(page, led);
    await page.until(() => pill(page) !== null, "the other half asked about", 6000);
    vi.spyOn(page.bench.session.lighting, "otherHalf").mockResolvedValue("current");
    await page.click(page.button(termFor("send.otherHalfCheck", "technical")));
    await page.until(() => pill(page) === null, "the note gone");
    expect(page.state().device.otherHalf).toBe("current");
  });
});

describe("a keyboard in one piece", () => {
  it("is never asked about another half's lights by name, and shows no note", async () => {
    const page = await mountWorkbench(<ConnectionChip />, { board: { ...glove80Board, otherHalf: undefined }, mode: "draft" });
    await sendALight(page, 34);
    await page.wait(5000);
    expect(page.state().device.otherHalf).toBeNull();
    expect(pill(page)).toBeNull();
  });
});

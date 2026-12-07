// @vitest-environment happy-dom
// Review & send, clicked: a change made on the keymap waits in the draft, the
// chip offers it, the review window lists it, and Send writes it to the
// simulated Glove80 and leaves the draft empty. A keyboard that stops answering
// while it stores the lights gets a message that says so and keeps the draft.

import { describe, expect, it } from "vitest";
import type { KeyAction } from "../../model/action-types";
import { glove80Board } from "../../session/mock/glove80";
import { RequestTimeout } from "../../session/link-watchdog";
import { mountWorkbench } from "../../test/mount";
import { draftGroups, draftSize } from "../../workbench/draft/changes";
import { KeymapCenter } from "../keymap/KeymapCenter";
import { MessageHost } from "../messages/MessageHost";
import { ConnectionChip } from "./ConnectionChip";

const hid = (key: string): KeyAction => ({ Single: { Key: { Hid: key } } }) as KeyAction;

describe("Review & send", () => {
  it("sends what the keymap changed in Draft, then says the keyboard is up to date", async () => {
    const page = await mountWorkbench(
      <>
        <ConnectionChip />
        <KeymapCenter />
        <MessageHost />
      </>,
      { board: glove80Board, mode: "draft" },
    );
    await page.dispatch({ type: "uiLayer", layer: 0 });
    expect(page.shows("Up to date")).toBe(true);

    await page.drag(page.canvasKey(0, 0), page.canvasKey(0, 1));
    await page.until(() => draftSize(draftGroups(page.state())) === 2, "the swap in the draft");
    expect(page.shows("Up to date")).toBe(false);

    await page.click(page.button("Review & send"));
    expect(page.page.querySelector('[role="dialog"][aria-label="Review and send"]')).not.toBeNull();
    expect(page.shows("2 changes not on the keyboard yet.")).toBe(true);

    await page.click(page.button("Send 2 changes"));
    await page.until(() => page.shows("Up to date"), "the send");
    const [base] = await page.bench.session.keymap.readAll(); // row 0 starts the layer
    expect(base.actions[0]).toEqual(hid("F2"));
    expect(base.actions[1]).toEqual(hid("F1"));
    expect(draftSize(draftGroups(page.state()))).toBe(0);
    // The window closes on its own once the keyboard has everything, and says so.
    expect(page.page.querySelector('[aria-label="Review and send"]')).toBeNull();
    expect(page.shows("2 changes sent")).toBe(true);
  });

  it("Keep editing closes the window and sends nothing", async () => {
    const page = await mountWorkbench(
      <>
        <ConnectionChip />
        <KeymapCenter />
      </>,
      { board: glove80Board, mode: "draft" },
    );
    await page.dispatch({ type: "uiLayer", layer: 0 });
    await page.drag(page.canvasKey(0, 0), page.canvasKey(0, 1));
    await page.until(() => draftSize(draftGroups(page.state())) === 2, "the swap in the draft");
    await page.click(page.button("Review & send"));
    await page.click(page.button("Keep editing"));
    expect(page.page.querySelector('[aria-label="Review and send"]')).toBeNull();
    const [base] = await page.bench.session.keymap.readAll();
    expect(base.actions[0]).toEqual(hid("F1"));
    expect(draftSize(draftGroups(page.state()))).toBe(2);
  });

  it("says plainly that nothing was saved when the keyboard stops answering while it stores the lights", async () => {
    const page = await mountWorkbench(
      <>
        <ConnectionChip />
        <MessageHost />
      </>,
      { board: glove80Board, mode: "draft" },
    );
    // It takes the lights, then does not answer while it stores them: the link is closed, so nothing reads back.
    const { scenes } = page.bench.session.lighting;
    const readScenes = scenes.readScenes.bind(scenes);
    let closed = false;
    scenes.replaceScenes = async (_cells, onProgress) => {
      onProgress?.(0);
      closed = true;
      throw new RequestTimeout("commit_lighting_scene_replace", 120_000);
    };
    scenes.readScenes = () => (closed ? Promise.reject(new Error("the link is closed")) : readScenes());
    await page.run(() => page.bench.io.setLayerLights(0, [{ led_id: 0, effect: { Solid: { color: { r: 0, g: 0, b: 255 } } }, ttl_ms: undefined }]));
    await page.click(page.button("Review & send"));
    await page.click(page.button(/^Send \d+ change/));
    await page.until(() => page.shows("Nothing was saved: the keyboard did not answer in 120 s"), "the message");
    expect(page.shows("could not be sent")).toBe(false);
    expect(page.shows("Your changes stay in the draft")).toBe(true);
    expect(draftSize(draftGroups(page.state()))).toBeGreaterThan(0);
  });
});

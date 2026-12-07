// Send's progress and a keyboard that stops answering (the RGB scheme report):
// the layer lights go in chunks, counted down cell by cell, then the keyboard
// stores them all at once; when it does not answer in time the message leads
// with what that means and the draft keeps every change.

import { describe, expect, it } from "vitest";
import { withTestWorkbench, type TestBoard, type TestWorkbench } from "../../test/harness";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { RequestTimeout } from "../../session/link-watchdog";
import type { KeyAction } from "../../model/action-types";
import type { WriteProgress } from "../../model/busy-state";
import { busyOf } from "../../model/busy-state";
import { draftOf } from "./base";
import { draftGroups, draftSize } from "./changes";

const key = (code: string) => ({ Single: { Key: { Hid: code } } }) as KeyAction;
const lights = (count: number) =>
  Array.from({ length: count }, (_, led_id) => ({ led_id, effect: { Solid: { color: { r: 0, g: 0, b: 255 } } }, ttl_ms: undefined }));

/** The progress Send reported, in order. */
const progressOf = (bench: TestWorkbench): WriteProgress[] =>
  bench.dispatched.flatMap((action) => (action.type === "sendProgress" ? [action.progress] : []));

/** A keyboard that takes the layer lights' chunks, then does not answer while it stores them: its link is closed, so nothing reads back. */
function stallsWhileStoring(bench: TestWorkbench) {
  const { scenes } = bench.session.lighting;
  let closed = false;
  scenes.replaceScenes = async (cells, onProgress) => {
    onProgress?.(cells.length);
    onProgress?.(0);
    closed = true;
    throw new RequestTimeout("commit_lighting_scene_replace", 120_000);
  };
  const readScenes = scenes.readScenes.bind(scenes);
  scenes.readScenes = () => (closed ? Promise.reject(new Error("the link is closed")) : readScenes());
}

const GO60_FILE: TestBoard = { fixture: "go60-magic" };

describe("Send's progress", () => {
  for (const [name, board] of [
    ["the simulated Glove80", glove80Board],
    ["the Go60 file", GO60_FILE],
  ] as const) {
    it(`counts the layer lights down to the keyboard storing them, on ${name}`, async () => {
      await withTestWorkbench(board, { mode: "draft" }, async (bench) => {
        expect(bench.io.setLayerLights(0, lights(30)).ok).toBe(true);
        const total = bench.state().want.scenes.length;
        expect(await bench.io.applyBatch()).toEqual({ ok: true });
        const cells = progressOf(bench).flatMap((progress) => (progress.cells ? [progress.cells] : []));
        expect(cells[0]).toEqual({ left: total, total });
        expect(cells.at(-1)).toEqual({ left: 0, total });
        expect(cells.map(({ left }) => left)).toEqual([...cells.map(({ left }) => left)].sort((a, b) => b - a));
        expect(busyOf(bench.state()).sendProgress).toBeNull();
      });
    });
  }

  for (const [name, board] of [
    ["the plain 36", plain36Board],
    ["a Glove80 file without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ] as const) {
    it(`says only which step it is on where nothing is counted in cells, on ${name}`, async () => {
      await withTestWorkbench(board as TestBoard, { mode: "draft" }, async (bench) => {
        await bench.io.setKey(0, 0, 0, key("F13"));
        expect(await bench.io.applyBatch()).toEqual({ ok: true });
        expect(progressOf(bench)).toEqual([{ step: 0, steps: 1 }]);
      });
    });
  }
});

describe("A keyboard that does not answer while storing the layer lights", () => {
  const said = (lead: string, cells: number) =>
    `${lead}: the keyboard did not answer in 120 s while storing the layer lights (${cells} cells), so the link was closed. ` +
    "Your changes stay in the draft: connect again and Send, which sends only what the keyboard does not have.";

  it("says nothing was saved, and keeps the draft", async () => {
    await withTestWorkbench(glove80Board, { mode: "draft" }, async (bench) => {
      bench.io.setLayerLights(0, lights(30));
      const cells = bench.state().want.scenes.length;
      const drafted = draftOf(bench.state()).changes;
      stallsWhileStoring(bench);
      const sent = await bench.io.applyBatch();
      expect(sent).toMatchObject({ ok: false, message: said("Nothing was saved", cells), linkClosed: true, waiting: draftSize(draftGroups(bench.state())) });
      expect(draftOf(bench.state()).changes).toEqual(drafted);
      expect(busyOf(bench.state()).sendProgress).toBeNull();
    });
  });

  it("says only part was saved when keys went first, and keeps the draft", async () => {
    await withTestWorkbench(glove80Board, { mode: "draft" }, async (bench) => {
      await bench.io.setKey(0, 0, 0, key("F13"));
      bench.io.setLayerLights(0, lights(30));
      const cells = bench.state().want.scenes.length;
      stallsWhileStoring(bench);
      const sent = await bench.io.applyBatch();
      expect(sent).toMatchObject({ ok: false, message: said("Only part of the draft was saved", cells), linkClosed: true });
      expect(draftOf(bench.state()).changes.some(({ item }) => item.kind === "lighting")).toBe(true);
    });
  });

  it("in Live: says the same, and the change stays in the draft", async () => {
    await withTestWorkbench(glove80Board, { mode: "live" }, async (bench) => {
      stallsWhileStoring(bench);
      const cells = lights(30).map(({ led_id, effect }) => ({ led: led_id, effect }));
      const done = await bench.io.apply("set_layer_lights", { layer: 0, cells });
      expect(done).toEqual({ ok: false, message: said("Nothing was saved", bench.state().want.scenes.length) });
      expect(draftOf(bench.state()).changes.length).toBeGreaterThan(0);
    });
  });
});

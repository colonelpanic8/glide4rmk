// @vitest-environment happy-dom
// Review & send, discarding a layer change: a moved layer comes back with
// everything the move rewrote (todo 8). The combo, the tap pattern and the fork
// that turn the moved layer on are rewritten by the move; discarding the move
// in the review window puts them back, so nothing names the slot the layer was
// moved to, and the draft is empty.

import { describe, expect, it } from "vitest";
import type { ComboDefinition, Fork, KeyAction, Morse } from "../../model/action-types";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench } from "../../test/mount";
import { draftOf } from "../../workbench/draft/base";
import { layerMetadataOf } from "../../model/wanted";
import { ConnectionChip } from "./ConnectionChip";

const layerOn = (layer: number): KeyAction => ({ Single: { LayerOn: layer } }) as KeyAction;
const GAMES = 3;

describe("Review & send: discarding a layer change", () => {
  it("puts back the combo, the tap pattern and the fork the move rewrote", async () => {
    const [combo] = glove80Board.seedCombos!;
    const [morse] = glove80Board.seedMorse!;
    const [fork] = glove80Board.seedForks!;
    const board = {
      ...glove80Board,
      seedCombos: [{ Actions: { ...("Actions" in combo ? combo.Actions : ({} as never)), output: layerOn(GAMES) } }] as ComboDefinition[],
      seedMorse: [{ ...morse, actions: [[0b10, { Key: { Hid: "Escape" } }], [0b11, { LayerOn: GAMES }]] }] as Morse[],
      seedForks: [{ ...fork, positive_output: layerOn(GAMES) }] as Fork[],
      // Every layer reached from Base, no lights fixed to a layer: the move needs no question.
      initialDefaultLayer: 0,
      seedScenes: [], compiledScenes: [], conditionalScenes: [], seedRuntimeConditionalScenes: [],
    };
    const page = await mountWorkbench(<ConnectionChip />, { board, mode: "draft" });
    const names = layerMetadataOf(page.state())!.map((slot) => slot.name);
    const base = page.state().base;

    await page.run(async () => expect(await page.bench.io.moveLayer(GAMES, 1)).toEqual({ ok: true }));
    // The move rewrote all three to the slot Games now sits in.
    const want = page.state().want;
    expect(layerMetadataOf(page.state())![1].name).toBe(names[GAMES]);
    expect(JSON.stringify([want.combos[0], want.morse[0], want.forks[0]])).toContain('"LayerOn":1');

    await page.click(page.button("Review & send"));
    // One line: what the move rewrote is counted in it, with no line of its own.
    const rows = [...page.page.querySelectorAll('[aria-label="Review and send"] li')];
    expect(rows.map((li) => li.textContent)).toEqual([expect.stringMatching(/^Layers: 3 layers moved/)]);
    expect(rows[0].textContent).toContain("the moved layers' keys and lights and what names them");
    await page.click(rows[0].querySelector("button")!);

    const after = page.state().want;
    expect(after.combos[0]).toEqual(base.combos[0]);
    expect(after.morse[0]).toEqual(base.morse[0]);
    expect(after.forks[0]).toEqual(base.forks[0]);
    expect(layerMetadataOf(page.state())!.map((slot) => slot.name)).toEqual(names);
    expect(draftOf(page.state()).changes.map(({ item }) => item)).toEqual([]);
    expect(page.shows("Nothing to send: the keyboard has every change.")).toBe(true);
  });
});

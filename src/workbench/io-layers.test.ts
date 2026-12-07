import { withTestWorkbench, type TestBoard } from "../test/harness";
import { plain36Board } from "../session/mock/plain36";
import { describe, expect, it, vi } from "vitest";
import { storedSegmentsOf } from "../session/mock/board";
import { glove80Board } from "../session/mock/glove80";
import type { RynkSession } from "../session/types";
import { type WorkbenchIo } from "./io";
import type { WorkbenchState } from "../model/workbench-state";
import { draftOf } from "./draft/base";
import { layerMetadataOf } from "../model/wanted";

/** A simulated Glove80 in Live (or in Draft) with the io the workbench uses. */
async function withLayers(
  check: (session: RynkSession, io: WorkbenchIo, state: () => WorkbenchState) => Promise<void>,
  painted = false,
  draft = false,
) {
  const board = {
    ...glove80Board,
    defaultLayers: glove80Board.defaultLayers.map((layer) => layer.map(() => "No" as const)),
    initialDefaultLayer: 0,
    seedCombos: [], seedMorse: [], seedForks: [],
    seedScenes: painted ? [{ layer: 1, led_id: 4, effect: { Solid: { color: { r: 1, g: 2, b: 3 } } } }] : [],
    compiledScenes: [], conditionalScenes: [], seedRuntimeConditionalScenes: [],
  };
  await withTestWorkbench(board, { mode: draft ? "draft" : "live" }, ({ session, io, state }) => check(session, io, state));
}

describe("layer transaction preflight", () => {
  it("rejects deleting painted lighting without writing a rollback snapshot", async () => {
    await withLayers(async (session, io) => {
      const write = vi.spyOn(session.keymap, "setRows");
      const rename = vi.spyOn(session.keymap, "setLayerMetadata");
      expect(await io.deleteLayer(1)).toEqual({
        ok: false, message: "Lower still has painted lighting; clear it first",
      });
      expect(write).not.toHaveBeenCalled();
      expect(rename).not.toHaveBeenCalled();
    }, true);
  });

  it("still restores the original snapshot when a write fails after preflight", async () => {
    await withLayers(async (session, io) => {
      const before = await session.keymap.readAll();
      const everything = vi.spyOn(session.keymap, "replaceAll");
      vi.spyOn(session.keymap, "setLayerMetadata").mockRejectedValueOnce(new Error("flash failed"));
      expect(await io.deleteLayer(1)).toEqual({ ok: false, message: "Layer 2's name did not reach the keyboard: flash failed; nothing was changed" });
      expect(everything).not.toHaveBeenCalled(); // only what changes is written, and written back (ADR 0012)
      expect(await session.keymap.readAll()).toEqual(before);
      expect((await session.keymap.getLayerMetadata(1)).name).toBe("Lower");
    });
  });

  it("stores only the rows whose keys move, not the whole keymap", async () => {
    await withLayers(async (session, io) => {
      const letter = { Single: { Key: { Hid: "A" } } } as const;
      for (const col of [0, 1, 2]) await session.keymap.setKey(1, 0, col, letter as never);
      const before = storedSegmentsOf(session);
      expect(await io.moveLayer(1, 2)).toEqual({ ok: true });
      expect(storedSegmentsOf(session) - before).toBe(2); // the keys leave one row of layer 1 and arrive on one row of layer 2
    });
  });
});

describe("a layer operation in Draft", () => {
  it("rewrites what you want, writes nothing, and Send stores only what differs", async () => {
    await withLayers(async (session, io, state) => {
      const letter = { Single: { Key: { Hid: "A" } } } as const;
      for (const col of [0, 1, 2]) await io.setKey(1, 0, col, letter as never);
      const names = layerMetadataOf(state())!.map((slot) => slot.name);
      const before = storedSegmentsOf(session);
      const rename = vi.spyOn(session.keymap, "setLayerMetadata");
      // The drafted keys move with their layer.
      expect(await io.moveLayer(1, 2)).toEqual({ ok: true });
      expect(storedSegmentsOf(session)).toBe(before);
      expect(rename).not.toHaveBeenCalled();
      expect(layerMetadataOf(state())!.slice(1, 3).map((slot) => slot.name)).toEqual([names[2], names[1]]);
      expect(state().want.layers[2].slice(0, 3)).toEqual([letter, letter, letter]);
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect(storedSegmentsOf(session) - before).toBe(1); // one row of layer 2: layer 1 never held them on the keyboard
      expect((await session.keymap.getLayerMetadata(2)).name).toBe(names[1]);
      expect(draftOf(state()).changes).toEqual([]);
    }, false, true);
  });

  it("names, macros and settings wait in the draft until Send", async () => {
    await withLayers(async (session, io, state) => {
      expect(await io.renameLayer(1, "Nav")).toEqual({ ok: true });
      io.setDefaultLayer(2);
      expect((await session.keymap.getLayerMetadata(1)).name).not.toBe("Nav");
      expect(draftOf(state()).changes.map(({ item }) => item.kind)).toEqual(["layerMetadata", "defaultLayer"]);
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect((await session.keymap.getLayerMetadata(1)).name).toBe("Nav");
      expect((await session.keymap.layerState()).defaultLayer).toBe(2);
      expect(draftOf(state()).changes).toEqual([]);
    }, false, true);
  });
});

describe("renaming a layer in Live", () => {
  it("is the rename_layer operation: one change through Send's path, read back, and one Undo step", async () => {
    await withLayers(async (session, io, state) => {
      const before = (await session.keymap.getLayerMetadata(1)).name;
      expect(await io.renameLayer(1, "Nav")).toEqual({ ok: true });
      expect((await session.keymap.getLayerMetadata(1)).name).toBe("Nav");
      expect(layerMetadataOf(state())![1].name).toBe("Nav");
      expect(draftOf(state()).changes).toEqual([]);
      expect(state().history.past.at(-1)?.changes.map(({ item }) => item.kind)).toEqual(["layerMetadata"]);
      expect(await io.travel("undo")).toEqual({ ok: true });
      expect((await session.keymap.getLayerMetadata(1)).name).toBe(before);
    });
  });

  it("refuses a taken name and writes nothing", async () => {
    await withLayers(async (session, io, state) => {
      const taken = layerMetadataOf(state())![2].name;
      const write = vi.spyOn(session.keymap, "setLayerMetadata");
      expect(await io.renameLayer(1, taken)).toEqual({ ok: false, message: `there is a layer called ${taken} already` });
      expect(write).not.toHaveBeenCalled();
    });
  });
});

describe("undo while a layer operation runs", () => {
  it("is refused, so the operation's commit cannot put the undone change back", async () => {
    // Guard asks before the layer is moved, and the person has not answered yet.
    let asked = false;
    let answer = () => {};
    const judge = () => {
      asked = true;
      return new Promise<{ ok: true }>((resolve) => (answer = () => resolve({ ok: true })));
    };
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft", io: { judge } }, async ({ io, state }) => {
      const A = { Single: { Key: { Hid: "A" } } } as const;
      await io.setKey(0, 0, 0, A);
      const running = io.moveLayer(1, 2);
      await vi.waitFor(() => expect(asked).toBe(true));
      expect(await io.travel("undo")).toEqual({ ok: false, message: "Nothing to undo now" });
      answer();
      expect(await running).toMatchObject({ ok: true });
      expect(state().want.layers[0][0]).toEqual(A);
    });
  });
});

describe("a keyboard without a pointing device", () => {
  const BOARDS: Array<[string, TestBoard]> = [
    ["the plain 36", plain36Board],
    ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
  ];

  it.each(BOARDS)("moves its layers on %s, in Draft and in Live", async (_, board) => {
    for (const mode of ["draft", "live"] as const) {
      await withTestWorkbench(board, { mode }, async ({ io, state }) => {
        const names = () => layerMetadataOf(state())!.filter((slot) => slot.occupied).map((slot) => slot.name);
        const [base, second, third] = names();
        expect(await io.moveLayer(2, 1)).toEqual({ ok: true });
        expect(names().slice(0, 3)).toEqual([base, third, second]);
        // A delete is judged on what refers to the layer, not refused for want of pointing.
        const deleted = await io.deleteLayer(1);
        if (!deleted.ok) expect(deleted.message).not.toMatch(/pointing/);
      });
    }
  });

  it("still refuses on a keyboard with one whose configuration was not read", async () => {
    await withTestWorkbench({ fixture: "plain" }, { mode: "draft" }, async ({ io, state, dispatch, capabilities }) => {
      expect(capabilities.has("pointing")).toBe(true);
      dispatch({ type: "commit", image: { ...state().want, pointing: null } });
      expect(await io.moveLayer(2, 1)).toEqual({
        ok: false,
        message: "pointing configuration could not be read, so layer references cannot be rewritten safely",
      });
    });
  });
});

describe("a macro that turns a layer on", () => {
  const BOARDS: Array<[string, TestBoard]> = [
    ["a Glove80", { fixture: "plain" }],
    ["a Glove80 without lighting or pointing", { fixture: "plain", board: { lighting: false, pointing: false } }],
    ["the plain 36", plain36Board],
  ];

  it.each(BOARDS)("follows the layer when it moves, on %s, to the keyboard", async (_, board) => {
    await withTestWorkbench(board, { mode: "draft" }, async ({ io, state, dispatch }) => {
      const top = layerMetadataOf(state())!.filter((slot) => slot.occupied).length - 1;
      const macro = (layer: number) => [{ Tap: { LayerOn: layer } }, { Tap: { Key: { Hid: "A" } } }];
      dispatch({ type: "commit", image: { ...state().want, macroOps: [macro(top)] as never } });
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect(state().base.macroOps?.[0]).toEqual(macro(top));

      expect(await io.moveLayer(top, 1)).toEqual({ ok: true });
      expect(state().want.macroOps?.[0]).toEqual(macro(1));
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect(state().base.macroOps?.[0]).toEqual(macro(1));
      expect(draftOf(state()).changes).toEqual([]);
    });
  });
});

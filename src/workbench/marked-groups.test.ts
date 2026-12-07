// Key groups the person marks (ADR 0057): a board the registry does not know
// (the plain 36) gets them, kept as a layout note (one Undo step, nothing
// sent), and a Flow that needs the home row runs there; a board whose profile
// has its groups keeps its own.

import { describe, expect, it } from "vitest";
import { plain36Board } from "../session/mock/plain36";
import { withTestWorkbench } from "../test/harness";
import { flowNotFor } from "../operations/flows";
import { shippedFlows } from "./flow-catalog";
import { GLOVE80_KEY_GROUPS } from "../model/boards/key-groups";
import { withGroupMarked } from "../model/boards/marked-groups";
import { exportDocument } from "../config/transfer";
import { keyGroupsFromFile } from "../config/key-groups";
import { offlineGlove80Catalog } from "../session/offline/glove80";

describe("key groups the person marks", () => {
  it("let a home-row Flow run on the plain 36, one Undo step each, nothing sent", async () => {
    const { flows } = await shippedFlows();
    const create = flows.find(({ uid }) => uid === "hrm_create")!;
    await withTestWorkbench(plain36Board, { mode: "live" }, async (bench) => {
      const { io, state, bundle } = bench;
      expect(bench.flows.board.groups).toBeNull();
      expect(flowNotFor(create, bench.flows.board, bench.flows.has)).toBe("Needs the home row marked: Layout properties → Details → Key groups.");

      // The plain 36's home row: A S D F and J K L ; on its middle row.
      const home = bundle.model.keys
        .filter(({ row, col }) => row === 1 && (col < 4 || col > 7))
        .map(({ row, col }) => ({ row, col }));
      expect(home).toHaveLength(8);
      const sent = bench.dispatched.length;
      io.setKeyGroups(withGroupMarked(state().keyGroups, "home_row", home));
      expect(state().history.past).toHaveLength(1);
      expect(state().basedOn).toEqual([]);
      expect(bench.dispatched.slice(sent).map(({ type }) => type)).toEqual(["notesSet"]);
      const groups = bench.flows.board.groups!;
      expect(groups.home_row.map(({ finger }) => finger)).toEqual(["pinky", "ring", "middle", "index", "index", "middle", "ring", "pinky"]);
      expect(flowNotFor(create, bench.flows.board, bench.flows.has)).toBeNull();

      const run = await io.runFlow(create, { mod_preset: "GACS" }, bench.flows);
      expect(run).toMatchObject({ ok: true });
      const base = state().want.layers[0];
      expect(home.every(({ row, col }) => { const action = base[row * bundle.caps.num_cols + col]; return typeof action === "object" && "TapHold" in action; })).toBe(true);

      await io.travel("undo");
      await io.travel("undo");
      expect(state().keyGroups).toEqual({});
    });
  });

  it("are not the groups of a board the registry knows: a Glove80 file keeps its own", async () => {
    await withTestWorkbench({ fixture: "plain", board: { lighting: false, pointing: false } }, { mode: "draft" }, async (bench) => {
      bench.io.setKeyGroups({ home_row: [{ row: 0, col: 0 }] });
      expect(bench.flows.board.groups).toBe(GLOVE80_KEY_GROUPS);
    });
  });

  it("are saved with the layout and read back", async () => {
    await withTestWorkbench({ fixture: "plain", board: { lighting: false, pointing: false } }, { mode: "draft" }, async ({ io, state }) => {
      const marks = { thumbs: [{ row: 5, col: 3 }, { row: 5, col: 10 }] };
      io.setKeyGroups(marks);
      for (const format of ["toml", "moergo-json"] as const) {
        expect(keyGroupsFromFile(exportDocument(state(), offlineGlove80Catalog(), format), format)).toEqual(marks);
      }
    });
  });
});

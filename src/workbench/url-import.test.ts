// Importing a layout downloaded from a URL into a workbench: through the same
// readImport -> io.importLayout path as a local file, with Guard, Draft/Live,
// and single-step Undo.

import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { initSync } from "../vendor/moergo-config-wasm/moergo_config_wasm";
import { initSync as initRynkSync } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { renderDocument, snapshotFromState } from "../config/document";
import { readImport } from "../config/transfer";
import { fetchLayoutFromUrl } from "../config/url-import";
import { storedSegmentsOf } from "../session/mock/board";
import { offlineGlove80Catalog, openOfflineGlove80 } from "../session/offline/glove80";
import { openOfflineDocument } from "../session/offline/document";
import { withTestWorkbench, fixtureText } from "../test/harness";
import { draftOf } from "./draft/base";

beforeAll(() => {
  initSync({ module: readFileSync("src/vendor/moergo-config-wasm/moergo_config_wasm_bg.wasm") });
  initRynkSync({ module: readFileSync("src/vendor/rynk-wasm/rynk_wasm_bg.wasm") });
});

const catalog = offlineGlove80Catalog();
const letter = (code: string) => ({ Single: { Key: { Hid: code } } }) as KeyAction;

describe("workbench URL import", () => {
  it("downloads a GitHub blob TOML and stages it in Draft with single-step Undo", async () => {
    await withTestWorkbench(openOfflineGlove80(), { mode: "draft" }, async ({ session, bundle, io, state }) => {
      const snapshot = structuredClone(snapshotFromState(state()));
      snapshot.layers[0][0] = letter("Q");
      snapshot.layers[1][2] = letter("W");
      const toml = renderDocument(snapshot, catalog, "toml");

      const fetchMock = vi.fn<typeof fetch>(async () => new Response(toml, { status: 200 }));
      const fetched = await fetchLayoutFromUrl(
        "https://github.com/moosylog/layouts/blob/main/travel.toml",
        { fetch: fetchMock },
      );

      expect(fetchMock).toHaveBeenCalledWith(
        "https://raw.githubusercontent.com/moosylog/layouts/main/travel.toml",
        undefined,
      );
      expect(fetched.name).toBe("travel.toml");

      const storedBefore = storedSegmentsOf(session);
      const { layout, written } = await io.importLayout(
        readImport({ text: fetched.text, bundle, state: state(), catalog }),
      );
      expect(written).toEqual({ ok: true });
      expect(layout.changedKeys).toBe(2);
      expect(storedSegmentsOf(session)).toBe(storedBefore);
      expect(draftOf(state()).changes.map(({ item }) => item)).toEqual([
        { kind: "key", layer: 0, offset: 0 },
        { kind: "key", layer: 1, offset: 2 },
      ]);
      expect(state().history.past).toHaveLength(1);

      expect(await io.travel("undo")).toEqual({ ok: true });
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("downloads a MoErgo JSON layout from a raw URL and writes changed keys in Live", async () => {
    const baseSession = openOfflineDocument(fixtureText("plain")).session;
    await withTestWorkbench(baseSession, { mode: "live" }, async ({ session, bundle, io, state }) => {
      const snapshot = structuredClone(snapshotFromState(state()));
      snapshot.layers[0][0] = letter("Z");
      const json = renderDocument(snapshot, catalog, "moergo-json");

      const fetchMock = vi.fn<typeof fetch>(async () =>
        new Response(json, { status: 200, headers: { "content-type": "application/json" } }),
      );
      const fetched = await fetchLayoutFromUrl(
        "https://raw.githubusercontent.com/moosylog/layouts/main/backup.json",
        { fetch: fetchMock },
      );
      expect(fetched.name).toBe("backup.json");

      const { layout, written } = await io.importLayout(
        readImport({ text: fetched.text, bundle, state: state(), catalog }),
      );
      expect(written).toEqual({ ok: true });
      expect(layout.changedKeys).toBe(1);
      const readBack = await session.keymap.readAll();
      expect(readBack[0].actions[0]).toEqual(letter("Z"));
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("asks Guard once for a Gist URL import and leaves the board untouched when rejected", async () => {
    const judge = vi.fn(async () => ({
      ok: false as const,
      message: "Rejected by Guard",
      guarded: true as const,
    }));
    await withTestWorkbench(openOfflineGlove80(), { mode: "live", io: { judge } }, async ({ session, bundle, io, state }) => {
      const before = (await session.keymap.readAll())[0].actions;
      const snapshot = structuredClone(snapshotFromState(state()));
      snapshot.layers[0][0] = letter("K");
      const toml = renderDocument(snapshot, catalog, "toml");

      const fetchMock = vi.fn<typeof fetch>(async () => new Response(toml, { status: 200 }));
      const fetched = await fetchLayoutFromUrl(
        "https://gist.github.com/octocat/0123456789abcdef0123456789abcdef",
        { fetch: fetchMock },
      );
      const { written } = await io.importLayout(
        readImport({ text: fetched.text, bundle, state: state(), catalog }),
      );
      expect(written).toMatchObject({ ok: false, guarded: true });
      expect(judge).toHaveBeenCalledOnce();
      expect((await session.keymap.readAll())[0].actions).toEqual(before);
      expect(state().history.past).toEqual([]);
    });
  });
});

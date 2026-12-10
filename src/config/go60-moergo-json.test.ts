// The Go60's MoErgo JSON through the wasm client: MoErgo's factory default
// layout opens, saves back as a Go60 file, and imports onto a Glove80. The
// converter checks the key-by-key mapping itself (moergo-config
// `tests/moergo_go60.rs`).

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { offlineGlove80Catalog } from "../session/offline/glove80";
import { withTestWorkbench } from "../test/harness";
import { parseDocument, renderDocument } from "./document";
import { readImport } from "./transfer";

const catalog = offlineGlove80Catalog();
const FACTORY = readFileSync("src/test/fixtures/go60-factory-default.json", "utf8");
const GLOVE80_IGNITION = readFileSync("src/test/fixtures/glove80-ignition-windows.json", "utf8");
const cell = (row: number, col: number) => row * 14 + col;

describe("a Go60 MoErgo JSON file", () => {
  it("opens as a Go60 and saves back as one", () => {
    const { format, snapshot, notes } = parseDocument(FACTORY, catalog);
    expect(format).toBe("moergo-json");
    expect(snapshot.layers).toHaveLength(4);
    expect(snapshot.layers[0]).toHaveLength(5 * 14);
    expect(notes.filter((note) => !note.approximated)).toEqual([]);

    const saved = renderDocument(snapshot, catalog, "moergo-json", FACTORY);
    const document = JSON.parse(saved) as { keyboard: string; layers: unknown[][]; inputListeners: unknown };
    expect(document.keyboard).toBe("go60");
    expect(document.layers.every((layer) => layer.length === 60)).toBe(true);
    // The trackpads are the template's, kept as they were.
    expect(document.inputListeners).toEqual(JSON.parse(FACTORY).inputListeners);
    expect(parseDocument(saved, catalog).snapshot.layers).toEqual(snapshot.layers);
  });

  it("leaves the fourth Bluetooth profile unbound with a note instead of mapping to USER(3)", () => {
    const { snapshot, notes } = parseDocument(FACTORY, catalog);
    const magic = snapshot.layers[3];
    // Magic layer's Bluetooth keys sit on row 3, columns 2..5 (editor keys 38..41).
    expect(magic[cell(3, 2)]).toEqual({ Single: { User: 0 } });
    expect(magic[cell(3, 3)]).toEqual({ Single: { User: 1 } });
    expect(magic[cell(3, 4)]).toEqual({ Single: { User: 2 } });
    // Go60 RMK compiles 3 Bluetooth profiles, so USER(3) is next profile there.
    expect(magic[cell(3, 5)]).toBe("No");
    expect(notes).toContainEqual(
      expect.objectContaining({
        approximated: true,
        location: "layer 3, editor key 41 (r3,c5)",
        message: expect.stringMatching(/&bt_3.*3 Bluetooth profiles/),
      }),
    );

    // Glove80 still maps &bt_3 to USER(3) with no note.
    const glove80 = parseDocument(GLOVE80_IGNITION, catalog);
    expect(glove80.notes.filter((note) => note.message.includes("&bt_3"))).toEqual([]);
    expect(glove80.snapshot.layers.flat()).toContainEqual({ Single: { User: 3 } });

    // Exporting USER(3) (next profile) on a Go60 refuses rather than writing &bt_3.
    const withNext = structuredClone(snapshot);
    withNext.layers[3][cell(3, 5)] = { Single: { User: 3 } };
    expect(() => renderDocument(withNext, catalog, "moergo-json")).toThrow(/USER\(3\)/);
  });

  it("imports onto a Glove80 as a converted Go60 layout", async () => {
    // TailorKey's Glove80 has room for the factory layout's four layers.
    await withTestWorkbench({ fixture: "tailorkey" }, { mode: "draft" }, async ({ bundle, state }) => {
      const imported = readImport({ text: FACTORY, bundle, state: state(), catalog });
      expect(imported.sourceBoard).toBe("go60");
      expect(imported.targetBoard).toBe("glove80");
      expect(imported.converted).toBe(true);
    });
  });
});

import { describe, expect, it } from "vitest";
import { exportDocument } from "../config/transfer";
import { offlineGlove80Catalog } from "../session/offline/glove80";
import { withTailorKey } from "../test/tailorkey";
import { buildKeyReport } from "./key-report";
import { keyAsRynk, keyFromFile, layerAsRynk, layerFromFile } from "./key-report-file";

describe("a key as the layout file writes it, on TailorKey", () => {
  it("gives the key's token and the profile it uses, cut from what a save writes", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const text = exportDocument(state(), offlineGlove80Catalog(), "toml");
      const report = buildKeyReport(state(), bundle.caps.num_cols, { layer: 0, row: 3, col: 1 });
      const shown = keyFromFile(report, text, state().want);
      expect(shown.split("\n").slice(0, 2)).toEqual(["# Base · row 3, column 1", "MT(KC_A,LGui,HRM_pinky_v1_TK)"]);
      expect(shown).toContain("[behavior.morse.profiles.HRM_pinky_v1_TK]\n");
      expect(shown).not.toContain("[behavior.morse.profiles.HRM_ring_v1_TK]");
    });
  });

  it("finds the tap pattern, the fork and the combos by their place in the file", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const text = exportDocument(state(), offlineGlove80Catalog(), "toml");
      const cols = bundle.caps.num_cols;
      const dance = keyFromFile(buildKeyReport(state(), cols, { layer: 0, row: 0, col: 6 }), text, state().want);
      expect(dance).toContain('[[morse]]\nname = "morse 2"');
      expect(dance).toContain('[[fork]]\nname = "fork 0"\ntrigger = "TD(2)"');
      const corner = keyFromFile(buildKeyReport(state(), cols, { layer: 0, row: 0, col: 12 }), text, state().want);
      const combo = corner.slice(corner.indexOf("[[combo]]"));
      expect(combo).toMatch(/^\[\[combo\]\]\nname = "combo 0"/);
      expect(combo).toContain("layer = 0");
    });
  });

  it("writes Rynk's value where there is no layout file", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const report = buildKeyReport(state(), bundle.caps.num_cols, { layer: 0, row: 3, col: 1, address: "LH-C5R4" });
      expect(keyAsRynk(report)).toBe("# Base · row 3, column 1 · LH-C5R4\nTapHold(Key(Hid(A)), Modifier(LGui), 3)");
    });
  });

  it("extracts the open layer's TOML entry from the rendered layout file", async () => {
    await withTailorKey(async (_io, state) => {
      const text = exportDocument(state(), offlineGlove80Catalog(), "toml");
      const base = layerFromFile(text, 0);
      expect(base).toMatch(/^\[\[layer\]\]/);
      expect(base).toContain('name = "Base"');
      expect(base).toContain("MT(KC_A,LGui,HRM_pinky_v1_TK)");
      expect(base).not.toContain('name = "Typing"');

      const cursor = layerFromFile(text, 4);
      expect(cursor).toMatch(/^\[\[layer\]\]/);
      expect(cursor).toContain('name = "Cursor"');
      expect(cursor).toContain("MACRO(4)");

      expect(layerFromFile(text, 99)).toBeNull();
    });
  });

  it("writes Rynk notation row by row for a layer when there is no layout file", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const rendered = layerAsRynk(state().want, bundle.caps.num_cols, 0);
      const lines = rendered.split("\n");
      expect(lines[0]).toBe("# Base");
      expect(lines).toHaveLength(1 + bundle.caps.num_rows);
      expect(lines[4]).toContain("TapHold(Key(Hid(A)), Modifier(LGui), 3)");

      const unnamed = layerAsRynk({ ...state().want, metadata: [] }, bundle.caps.num_cols, 1);
      expect(unnamed.split("\n")[0]).toBe("# Layer 1");
    });
  });
});

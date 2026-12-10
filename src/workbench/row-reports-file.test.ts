import { describe, expect, it } from "vitest";
import { exportDocument } from "../config/transfer";
import { offlineGlove80Catalog } from "../session/offline/glove80";
import { withTailorKey } from "../test/tailorkey";
import { buildBehaviorReport, buildComboReport, buildLayerReport } from "./row-reports";
import { behaviorAsRynk, behaviorFromFile, comboAsRynk, comboFromFile, layerAsRynk, layerFromFile } from "./row-reports-file";

describe("row reports as the layout file writes them, on TailorKey", () => {
  it("cuts a layer's [[layer]] table from the layout file, and falls back to Rynk notation", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const text = exportDocument(state(), offlineGlove80Catalog(), "toml");
      const cols = bundle.caps.num_cols;
      const report = buildLayerReport(state(), cols, 0);
      const keys = state().want.layers[0];

      const fromFile = layerFromFile(report, text, keys, cols);
      expect(fromFile).toContain("# Base · layer 0");
      expect(fromFile).toContain("[[layer]]");
      expect(fromFile).toContain('name = "Base"');
      expect(fromFile).toContain("MT(KC_A,LGui,HRM_pinky_v1_TK)");

      const fallback = layerAsRynk(report, keys, cols);
      expect(fallback).toContain("# Base · layer 0");
      expect(fallback).toContain("TapHold(Key(Hid(A)), Modifier(LGui), 3)");
    });
  });

  it("cuts all [[combo]] entries for a grouped combo, and falls back to Rynk notation", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const text = exportDocument(state(), offlineGlove80Catalog(), "toml");
      const report = buildComboReport(state(), bundle.caps.num_cols, 0);

      const fromFile = comboFromFile(report, text, state().want);
      expect(fromFile).toMatch(/^# C0, C1\n\[\[combo\]\]/);
      expect(fromFile.match(/\[\[combo\]\]/g)).toHaveLength(report.slots.length);

      const fallback = comboAsRynk(report);
      expect(fallback).toContain("# combo_timeout_ms = 50");
      expect(fallback).toContain("C0, C1");
    });
  });

  it("cuts macro, morse, fork and profile tables from the layout file, and falls back to Rynk", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const text = exportDocument(state(), offlineGlove80Catalog(), "toml");
      const cols = bundle.caps.num_cols;

      const macro = buildBehaviorReport(state(), cols, "macros", 0);
      const macroText = behaviorFromFile(macro, text, state().want);
      expect(macroText).toContain("[[macro]]");
      expect(macroText).toContain("[[macro.operations]]");
      expect(behaviorAsRynk(macro)).toContain("# macro 0");

      const morse = buildBehaviorReport(state(), cols, "morse", 2);
      const morseText = behaviorFromFile(morse, text, state().want);
      expect(morseText).toContain('[[morse]]\nname = "morse 2"');
      expect(behaviorAsRynk(morse)).toContain("# morse 2");

      const fork = buildBehaviorReport(state(), cols, "forks", 0);
      const forkText = behaviorFromFile(fork, text, state().want);
      expect(forkText).toContain('[[fork]]\nname = "fork 0"\ntrigger = "TD(2)"');
      expect(behaviorAsRynk(fork)).toContain("trigger:");

      const profile = buildBehaviorReport(state(), cols, "profiles", 3);
      const profileText = behaviorFromFile(profile, text, state().want);
      expect(profileText).toContain("[behavior.morse.profiles.HRM_pinky_v1_TK]");
      expect(behaviorAsRynk(profile)).toContain("HRM_pinky_v1_TK");
    });
  });
});

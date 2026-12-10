import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { arrayEntries, keyToken, layerEntry, splitKeys, table } from "./toml-fragment";

const TAILORKEY = readFileSync(new URL("fixtures/tailorkey-v52-bilateral.toml", import.meta.url), "utf8");

describe("pieces of a layout file", () => {
  it("splits keys into one token per cell, keeping what is inside parentheses", () => {
    expect(splitKeys("KC_ESC MT(KC_A, LGui, hrm_pinky) --\nTH(KC_1, LSFT(KC_1), autoshift)")).toEqual([
      "KC_ESC",
      "MT(KC_A, LGui, hrm_pinky)",
      "--",
      "TH(KC_1, LSFT(KC_1), autoshift)",
    ]);
  });

  it("finds a key's token by layer and matrix offset", () => {
    // TailorKey's base layer, row 3 (home row), column 1: A with its pinky hold.
    expect(keyToken(TAILORKEY, 0, 3 * 14 + 1)).toBe("MT(KC_A, LGui, hrm_pinky)");
    expect(keyToken(TAILORKEY, 0, 5)).toBe("--");
    expect(keyToken(TAILORKEY, 40, 0)).toBeNull();
  });

  it("keeps an entry's sub-tables with it, and ends it at the next other table", () => {
    const macros = arrayEntries(TAILORKEY, "macro");
    expect(macros).toHaveLength(6);
    expect(macros[0]).toMatch(/^\[\[macro\]\]\nname = "Select line"/);
    expect(macros[0].match(/\[\[macro\.operations\]\]/g)).toHaveLength(4);
    expect(macros[5]).not.toContain("[behavior]");
    expect(arrayEntries(TAILORKEY, "combo")).toHaveLength(20);
  });

  it("finds a table by its name, without the tables under it", () => {
    expect(table(TAILORKEY, "behavior.morse.profiles.hrm_pinky")).toBe(
      ["[behavior.morse.profiles.hrm_pinky]", "enable_flow_tap = true", "hold_timeout_ms = 270", "quick_tap_ms = 300", "prior_idle_ms = 150", "opposite_hand_hold = true", 'mode = "normal"'].join("\n"),
    );
    expect(table(TAILORKEY, "behavior.morse")).not.toContain("default_profile");
    expect(table(TAILORKEY, "nothing.here")).toBeNull();
  });

  it("extracts a single layer entry with any layer sub-tables, or null out of range", () => {
    const base = layerEntry(TAILORKEY, 0);
    expect(base).toMatch(/^\[\[layer\]\]\nid = "base"\nname = "Base \(QWERTY\)"/);
    expect(base).toContain("MT(KC_A, LGui, hrm_pinky)");
    expect(base).not.toContain('id = "typing"');

    const cursor = layerEntry(TAILORKEY, 4);
    expect(cursor).toMatch(/^\[\[layer\]\]\nid = "cursor"\nname = "Cursor"/);
    expect(cursor).toContain("MACRO(4)");

    expect(layerEntry(TAILORKEY, -1)).toBeNull();
    expect(layerEntry(TAILORKEY, 99)).toBeNull();

    const withSub = [
      '[[layer]]',
      'name = "Nav"',
      'keys = """',
      'KC_A KC_B',
      '"""',
      '[layer.pointing]',
      'mode = "scroll"',
      '',
      '[[layer]]',
      'name = "Next"',
      'keys = """',
      'KC_C KC_D',
      '"""',
    ].join("\n");
    expect(layerEntry(withSub, 0)).toContain("[layer.pointing]\nmode = \"scroll\"");
    expect(layerEntry(withSub, 0)).not.toContain('name = "Next"');
    expect(layerEntry(withSub, 1)).toMatch(/^\[\[layer\]\]\nname = "Next"/);
  });
});

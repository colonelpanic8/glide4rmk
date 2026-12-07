import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import "../test/wasm";
import { loadCatalog, parseDocument } from "./document";
import { exportChecked } from "./transfer";
import { withTestWorkbench } from "../test/harness";
import { offlineCatalog } from "../session/offline/board";
import { openOfflineDocument } from "../session/offline/document";
import { ZMK_KEY_ALIASES, withKnownKeyNames } from "./zmk-key-aliases";

const kp = (value: string | number) => ({ value: "&kp", params: [{ value }] });
const parse = (text: string) => JSON.parse(text) as Record<string, unknown>;

describe("withKnownKeyNames", () => {
  it("renames a key wherever a MoErgo file binds one, at any depth", () => {
    const text = JSON.stringify({
      keyboard: "go60",
      layers: [[kp("PERIOD"), { value: "&kp", params: [{ value: "LG", params: [{ value: "PERIOD" }] }] }]],
      combos: [{ name: "c", binding: kp("LPRN"), keyPositions: [1, 2] }],
      macros: [{ name: "&m", bindings: [{ value: "&macro_tap", params: [kp("NUM_1")] }] }],
      tapDances: [{ name: "&t", bindings: [kp("C_PLAY_PAUSE"), kp("A")] }],
      modMorphs: [{ name: "&mm", cases: [{ binding: kp("LEFT_WIN"), mods: [] }] }],
    });
    expect(parse(withKnownKeyNames(text))).toEqual({
      keyboard: "go60",
      layers: [[kp("DOT"), { value: "&kp", params: [{ value: "LG", params: [{ value: "DOT" }] }] }]],
      combos: [{ name: "c", binding: kp("LPAR"), keyPositions: [1, 2] }],
      macros: [{ name: "&m", bindings: [{ value: "&macro_tap", params: [kp("N1")] }] }],
      tapDances: [{ name: "&t", bindings: [kp("C_PP"), kp("A")] }],
      modMorphs: [{ name: "&mm", cases: [{ binding: kp("LGUI"), mods: [] }] }],
    });
  });

  it("returns the same text when every name is one the converter reads", () => {
    const text = JSON.stringify({ keyboard: "go60", layers: [[kp("DOT"), { value: "&mo", params: [{ value: 2 }] }]] });
    expect(withKnownKeyNames(text)).toBe(text);
  });

  it("keeps what is not a binding as it is, for the reader to judge", () => {
    const text = JSON.stringify({ keyboard: "go60", layers: [[kp("PERIOD"), "junk", null]], combos: "junk", macros: [1] });
    expect(parse(withKnownKeyNames(text))).toEqual({ keyboard: "go60", layers: [[kp("DOT"), "junk", null]], combos: "junk", macros: [1] });
  });

  it("returns TOML and broken text as they are", () => {
    for (const text of ['[[keymap]]\nkey = "PERIOD"\n', "{ not json", "[]"]) expect(withKnownKeyNames(text)).toBe(text);
  });
});

describe("each other name, through the converter", () => {
  const factory = readFileSync("src/test/fixtures/go60-factory-default.json", "utf8");
  const catalog = offlineCatalog("go60");
  const withKey = (name: string) => {
    const document = JSON.parse(factory) as { layers: unknown[][] };
    document.layers[0][0] = kp(name);
    return JSON.stringify(document);
  };

  it.each(Object.entries(ZMK_KEY_ALIASES))("%s opens as %s", (alias, name) => {
    expect(() => parseDocument(JSON.stringify(JSON.parse(withKey(alias))), catalog)).not.toThrow();
    expect(parseDocument(withKey(alias), catalog).snapshot).toEqual(parseDocument(withKey(name), catalog).snapshot);
  });

  it("is never a name the converter reads itself, and never points at another other name", () => {
    for (const [alias, name] of Object.entries(ZMK_KEY_ALIASES)) {
      expect(withKnownKeyNames(withKey(alias))).not.toBe(withKey(alias));
      expect(ZMK_KEY_ALIASES[name]).toBeUndefined();
    }
  });

  it("opens a Go60 file whose key is LG(PERIOD) as the app opens it, and saves it as a file that opens again", async () => {
    const document = JSON.parse(factory) as { layers: unknown[][] };
    document.layers[1][16] = { value: "&kp", params: [{ value: "LG", params: [{ value: "PERIOD" }] }] };
    const text = JSON.stringify(document);
    const opened = openOfflineDocument(text);
    expect(opened.board).toBe("go60");
    await withTestWorkbench(opened.session, { mode: "draft" }, async ({ state, bundle, session }) => {
      const catalog = await loadCatalog(session, state(), bundle.extensionEffectNames, bundle.extensionPaletteNames);
      const saved = exportChecked(state(), catalog, "moergo-json", text, [], bundle.topology);
      expect(saved.check).toEqual({ ok: true });
      // Saved under the name the converter reads, as the same key: the file opens again as what was saved.
      expect(JSON.stringify((JSON.parse(saved.text) as { layers: unknown[][] }).layers[1][16])).toContain("DOT");
    });
  });
});

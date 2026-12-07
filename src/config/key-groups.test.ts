import { describe, expect, it } from "vitest";
import { modulesFromFile, withModules } from "./add-ons";
import { keyGroupsFromFile, withKeyGroups } from "./key-groups";

const TOML = 'default_layer = 0\n\n[[layer]]\nid = "layer0"\n';
const JSON_FILE = '{\n  "keyboard": "glove80",\n  "layout_parameters": {}\n}\n';
const MARKS = { home_row: [{ row: 1, col: 0 }, { row: 1, col: 9 }], thumbs: [{ row: 3, col: 2 }] };

describe("marked key groups in a layout file", () => {
  it("live in a TOML file as a comment line before its first table, beside the modules, and round-trip", () => {
    const written = withKeyGroups(withModules(TOML, "toml", ["lh-cirque"]), "toml", MARKS);
    expect(written.split("\n")[0]).toBe('# key_groups = "home_row:1.0 1.9;thumbs:3.2"');
    expect(keyGroupsFromFile(written, "toml")).toEqual(MARKS);
    expect(modulesFromFile(written, "toml")).toEqual(["lh-cirque"]);
    expect(withKeyGroups(written, "toml", {}).includes("key_groups")).toBe(false);
  });

  it("live in MoErgo JSON's layout parameters, a string as its schema asks", () => {
    const written = withKeyGroups(JSON_FILE, "moergo-json", MARKS);
    expect(JSON.parse(written).layout_parameters).toEqual({ key_groups: "home_row:1.0 1.9;thumbs:3.2" });
    expect(keyGroupsFromFile(written, "moergo-json")).toEqual(MARKS);
    expect(keyGroupsFromFile(TOML, "toml")).toEqual({});
  });
});

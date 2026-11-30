import { describe, expect, it } from "vitest";
import { noLabels, withLabel } from "../model/behavior-labels";
import { labelsFromToml, withTomlLabels } from "./behavior-labels";

const RENDERED = `default_layer = 0

[[morse]]
name = "morse 0"
tap = "A"

[[morse]]
name = "morse 1"
hold = "B"

[[macro]]
name = "macro 0"

[[macro.operations]]
operation = "tap"
keycode = "H"

[[fork]]
name = "fork 0"
trigger = "Dot"
`;

describe("labels in a TOML file", () => {
  it("writes names and descriptions into their tables and reads them back", () => {
    let labels = withLabel(noLabels(), "morse", 1, { name: 'Home "row"', description: "thumb hold" });
    labels = withLabel(labels, "macros", 0, { name: "Hi", description: "" });
    const text = withTomlLabels(RENDERED, labels);
    expect(text).toContain('[[morse]]\n# thumb hold\nname = "Home \\"row\\""\nhold = "B"');
    expect(text).toContain('[[macro]]\nname = "Hi"\n\n[[macro.operations]]');
    expect(text).toContain('name = "morse 0"'); // no label: the renderer's own name stays
    expect(labelsFromToml(text)).toEqual(labels);
  });

  it("takes the names the renderer made up for no name, and writing twice changes nothing more", () => {
    expect(labelsFromToml(RENDERED)).toEqual(noLabels());
    const labels = withLabel(noLabels(), "forks", 0, { name: "Shift dot", description: "colon" });
    const once = withTomlLabels(RENDERED, labels);
    expect(withTomlLabels(once, labels)).toBe(once);
  });

  it("reads a name a person wrote by hand", () => {
    expect(labelsFromToml('[[fork]]\nname = "Comma"\ntrigger = "Comma"\n').forks).toEqual({ 0: { name: "Comma", description: "" } });
  });
});

describe("a combo's name in a TOML file (ADR 0048)", () => {
  const COMBOS = `[[combo]]\nname = "combo 0"\npositions = []\n\n[[combo]]\nname = "combo 1"\npositions = []\n`;

  it("goes in its [[combo]] table, the n-th being slot n, and reads back", () => {
    const labels = withLabel(noLabels(), "combos", 1, { name: "Escape", description: "" });
    const text = withTomlLabels(COMBOS, labels);
    expect(text).toContain('name = "combo 0"');
    expect(text).toContain('[[combo]]\nname = "Escape"\npositions = []');
    expect(labelsFromToml(text)).toEqual(labels);
  });

  it("is none when the renderer made it up", () => {
    expect(labelsFromToml(COMBOS)).toEqual(noLabels());
  });
});

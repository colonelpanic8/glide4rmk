import { describe, expect, it } from "vitest";
import { noLabels } from "../model/behavior-labels";
import { serializeKeyAction } from "../model/clip";
import { emptyMorse } from "../model/slots";
import { layout, row } from "../test/image";
import { behaviorsAsText, copyCombos, copyLayers, readClip, serializeOf } from ".";

const image = layout().layer("Base", row("A B C")).layer("Sym", row("D E F")).build();
const facts = { board: "glove80", labels: noLabels() };

describe("what a clipboard text holds", () => {
  it("reads each kind back from the text Copy writes", () => {
    const layers = copyLayers(image, facts, [1]);
    expect(readClip(serializeOf({ kind: "layers", clip: layers }))).toEqual({ kind: "layers", clip: layers });
    const combos = copyCombos({ ...image, combos: [{ Positions: { positions: [{ row: 0, col: 0 }, { row: 0, col: 1 }], output: "No", layers: 1 } }] }, facts, [[0]]);
    expect(readClip(serializeOf({ kind: "combos", clip: combos }))).toEqual({ kind: "combos", clip: combos });
    expect(readClip(serializeKeyAction("Transparent"))).toMatchObject({ kind: "keys", clip: { keys: [{ action: "Transparent" }] } });
    const items = [{ kind: "morse" as const, value: { ...emptyMorse(), actions: [[1, { Key: { Hid: "A" } }]] } as never, name: "x", description: "", slot: 0 }];
    expect(readClip(behaviorsAsText(items))).toMatchObject({ kind: "behaviors", items: [{ name: "x" }] });
  });

  it("refuses our text from another version, and is null for anything else or a part out of shape", () => {
    expect(readClip(JSON.stringify({ kind: "glide4rmk/layers", version: 9 }))).toBe("The clipboard holds something this version of GLIDE4RMK can't paste. Copy it again.");
    expect(readClip(JSON.stringify({ kind: "glide4rmk/layers", version: 1, board: null, layerNames: [], behaviors: [], combos: [], layers: [{ slot: 0, name: "x", keys: [{ Bad: 1 }], encoders: [], lights: [], wake: false }] }))).toBeNull();
    expect(readClip("hello")).toBeNull();
    expect(readClip("{}")).toBeNull();
  });
});

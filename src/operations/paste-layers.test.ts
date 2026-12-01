import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyboardImage } from "../sync/image";
import { noLabels } from "../model/behavior-labels";
import { serializeLayerClip } from "../model/clip-groups";
import { emptyCombo, emptyMorse } from "../model/slots";
import { key, layout, mo, row } from "../test/image";
import { copyLayers, freeLayerName, runOperation, type OperationFacts, type OperationResult } from ".";

const facts = (board: string | null = "glove80"): OperationFacts => ({
  board,
  bleProfiles: 0,
  cols: 3,
  sceneCapacity: 8,
  ruleCapacity: null,
  activeLayers: [],
  compiledScenes: [],
  compiledRules: [],
  ledNodes: {},
  labels: noLabels(),
  macroSpace: null,
  holdTriggerCapacity: null,
});

const combo = (layers: number, output = key("Z")): ComboDefinition => ({ Positions: { positions: [{ row: 0, col: 0 }, { row: 0, col: 1 }], output, layers } });
const empty = emptyCombo();
const red = { Solid: { color: { r: 255, g: 0, b: 0 } } };

/** Base turns on Sym; Sym turns on Num and runs tap pattern 0; a combo only on Sym; Sym lights LED 2 and wakes the lights. */
function source(): KeyboardImage {
  return layout()
    .layer("Base", row("MO(1) A B"))
    .layer("Sym", [mo(2), { Morse: 0 } as KeyAction, key("C")])
    .layer("Num", row("D E F"))
    .vacant()
    .vacant()
    .combo(combo(1 << 1))
    .combo(combo(0xffffffff, key("Y")))
    .combo(empty)
    .combo(empty)
    .morse({ ...emptyMorse(), actions: [[1, { Key: { Hid: "Q" } }]] } as never)
    .morse(emptyMorse())
    .with({ scenes: [{ layer: 1, led_id: 2, effect: red as never }], wakeLayers: 1 << 1 })
    .build();
}

const ok = (result: OperationResult) => {
  if (!result.ok) throw new Error(result.message);
  return result;
};
const paste = (text: string, image = source(), at = facts()) => runOperation("paste_layers", image, { text }, at);
const copied = (slots: number[], image = source()) => serializeLayerClip(copyLayers(image, { board: "glove80", labels: noLabels() }, slots));

describe("pasting layers", () => {
  it("adds a copy after the last layer under a free name, with its keys, lights, wake bit and combo", () => {
    const result = ok(paste(copied([1])));
    const image = result.image;
    expect(image.metadata[3]).toEqual({ occupied: true, name: "Sym 2" });
    // Num is not copied: it is found by its name. The tap pattern is reused.
    expect(image.layers[3]).toEqual([mo(2), { Morse: 0 }, key("C")]);
    expect(image.scenes).toContainEqual({ layer: 3, led_id: 2, effect: red });
    expect(image.wakeLayers & (1 << 3)).not.toBe(0);
    // The same combo, already here, gains the new layer rather than a slot.
    expect(image.combos[0]).toEqual(combo((1 << 1) | (1 << 3)));
    expect(image.combos[2]).toEqual(empty);
    expect(result.notes?.[0]).toBe("Pasted 1 layer (Sym 2).");
  });

  it("points references between copied layers at the copies", () => {
    const image = ok(paste(copied([1, 2]))).image;
    expect(image.metadata.slice(3).map((slot) => slot.name)).toEqual(["Sym 2", "Num 2"]);
    expect(image.layers[3][0]).toEqual(mo(4));
  });

  it("empties a key that names a layer the keyboard does not have, and says so", () => {
    const other = layout().layer("Main", row("G H I")).vacant().build();
    const result = ok(paste(copied([1]), { ...other, morse: [emptyMorse()], combos: [empty] }));
    expect(result.image.metadata[1]).toEqual({ occupied: true, name: "Sym" });
    expect(result.image.layers[1][0]).toBe("No");
    // The tap pattern came along into the free slot; the combo found a free slot.
    expect(result.image.morse[0]).toEqual(source().morse[0]);
    expect(result.image.combos[0]).toEqual(combo(1 << 1));
    expect(result.notes).toContain("1 key named a layer this keyboard does not have, so it was emptied.");
  });

  it("refuses whole when there is no room, another board's layers, or another kind of text", () => {
    expect(paste(copied([0, 1, 2]))).toEqual({
      ok: false,
      message: "This keyboard has 3 layers in use; adding 3 would go over its 5. Delete a layer first, or copy fewer.",
    });
    expect(paste(copied([1]), source(), facts("go60"))).toMatchObject({ ok: false, message: expect.stringMatching(/^This layer was copied on a Glove80 and can't be pasted on a Go60/) });
    expect(paste("hello")).toEqual({ ok: false, message: "The clipboard holds no layers." });
  });
});

describe("a free layer name", () => {
  it("is the name, or the first free numbered one, within 32 bytes", () => {
    expect(freeLayerName("Sym", new Set())).toBe("Sym");
    expect(freeLayerName("Sym", new Set(["Sym", "Sym 2"]))).toBe("Sym 3");
    expect(freeLayerName("x".repeat(32), new Set(["x".repeat(32)]))).toBe(`${"x".repeat(30)} 2`);
  });
});

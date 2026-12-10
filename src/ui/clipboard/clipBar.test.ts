import { describe, expect, it } from "vitest";
import type { KeyClip } from "../../model/clip";
import { termFor, type TermId, type TermValues } from "../terms";
import { clipBarWords, listPasteLabel, pasteBlocked, pictureKeys } from "./clipBar";
import { heldKeys, type HeldClip } from "./clipStore";

const term = (id: TermId, values?: TermValues) => termFor(id, "friendly", values);
const clip = (count: number, behaviors = 0): KeyClip => ({
  board: "glove80",
  keys: Array.from({ length: count }, (_, col) => ({ place: { row: 0, col }, action: "No" as const })),
  behaviors: Array.from({ length: behaviors }, (_, slot) => ({ kind: "macros" as const, slot, value: [], name: "", description: "" })),
});
const held = (count: number, behaviors = 0): HeldClip =>
  heldKeys(clip(count, behaviors), "", Array.from({ length: count }, (_, col) => ({ row: 2, col })));
const layers = (count: number): HeldClip => ({ kind: "layers", text: "", count, board: "glove80", uses: 1, names: ["Sym", "Num"].slice(0, count) });

describe("what the clipboard bar says", () => {
  it("names how much is on it, with the behaviors that came along", () => {
    const words = clipBarWords({ held: held(3, 2), selected: 1, copied: false }, term);
    expect(words).toMatchObject({ what: "3 keys", chip: "Clipboard: 3 keys", uses: "with 2 behaviors they use", paste: "Paste 3 keys" });
    expect(clipBarWords({ held: held(1, 1), selected: 1, copied: false }, term)).toMatchObject({
      what: "1 key",
      uses: "with a behavior it uses",
      paste: "Paste the key",
    });
    expect(clipBarWords({ held: held(1), selected: 1, copied: false }, term).uses).toBeNull();
  });

  it("offers Copy for the selection unless it is what is on it", () => {
    expect(clipBarWords({ held: held(2), selected: 2, copied: false }, term).copy).toBe("Copy these 2 keys");
    expect(clipBarWords({ held: held(2), selected: 1, copied: false }, term).copy).toBe("Copy this key");
    expect(clipBarWords({ held: held(2), selected: 2, copied: true }, term).copy).toBeNull();
    expect(clipBarWords({ held: held(2), selected: 0, copied: false }, term).copy).toBeNull();
  });

  it("greys Paste with nothing selected, saying where to select", () => {
    expect(clipBarWords({ held: held(2), selected: 0, copied: false }, term).pasteReason).toBe("Select the key where the top-left copied key goes");
    expect(clipBarWords({ held: held(1), selected: 0, copied: false }, term).pasteReason).toBe("Select a key to paste on");
    expect(clipBarWords({ held: held(2), selected: 1, copied: false }, term).pasteReason).toBeNull();
  });

  it("allows Glove80 keys on Go60 and greys Paste on an unmapped board, except for one key", () => {
    expect(clipBarWords({ held: held(2), selected: 1, copied: false, board: "go60" }, term).pasteReason).toBeNull();
    expect(clipBarWords({ held: held(2), selected: 1, copied: false, board: null }, term).pasteReason).toBe(term("clip.otherBoard"));
    expect(clipBarWords({ held: held(1), selected: 1, copied: false, board: null }, term).pasteReason).toBeNull();
  });
});

describe("the bar's picture", () => {
  it("lights the keys copied on this board", () => {
    expect(pictureKeys(held(3), "glove80")).toEqual(new Set(["2,0", "2,1", "2,2"]));
  });

  it("has none for one key (drawn as its face) or keys from another board", () => {
    expect(pictureKeys(held(1), "glove80")).toBeNull();
    expect(pictureKeys(held(3), "go60")).toBeNull();
  });
});

describe("the clipboard holding layers", () => {
  it("names them and pastes them, never offering the keys' paste", () => {
    expect(clipBarWords({ held: layers(2), selected: 0, copied: false }, term)).toMatchObject({
      what: "2 layers",
      chip: "Clipboard: 2 layers",
      uses: "with a behavior it uses",
      paste: "Paste 2 layers",
      pasteReason: null,
    });
    expect(pictureKeys(layers(2), "glove80")).toBeNull();
  });

  it("says where it pastes when asked to paste something else, and that an empty clipboard has nothing", () => {
    expect(pasteBlocked(layers(2), "keys", term)).toBe("The clipboard holds 2 layers: paste them under the layer list");
    expect(pasteBlocked(layers(1), "combos", term)).toBe("The clipboard holds 1 layer: paste it under the layer list");
    expect(pasteBlocked(layers(2), "layers", term)).toBeNull();
    expect(pasteBlocked(null, "layers", term)).toBe("The clipboard is empty: copy something first");
    expect(listPasteLabel(layers(2), "layers", term)).toBe("Paste 2 layers");
    expect(listPasteLabel(layers(2), "combos", term)).toBe("Paste combo");
  });
});

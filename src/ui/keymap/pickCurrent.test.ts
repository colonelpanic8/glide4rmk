import { describe, expect, it } from "vitest";
import type { Action } from "../../model/action-types";
import { slotsOf } from "../../model/key-slots";
import { noModifiers } from "../../model/slots";
import { chipsFor, layerChoice, slotValue, tabFor, tileFor } from "./pickCurrent";
import { actionTile, keyTile, type TileGroup } from "./pickTiles";

const A = { Key: { Hid: "A" } } as Action;
const gui = { Modifier: { ...noModifiers(), left_gui: true } } as Action;
const homeRowA = { TapHold: [A, gui, 0] } as never;

describe("the value a key editor shows", () => {
  it("is the slot's action, or the whole key for a tap pattern or Transparent", () => {
    expect(slotValue(slotsOf(homeRowA), "tap")).toEqual(A);
    expect(slotValue(slotsOf(homeRowA), "hold")).toEqual(gui);
    expect(slotValue(slotsOf("Transparent"), "hold")).toBe("Transparent");
    expect(slotValue({ kind: "morse", index: 2 }, "tap")).toEqual({ Morse: 2 });
    expect(slotValue({ kind: "other" }, "tap")).toBeNull();
  });

  it("opens the tab it is picked in", () => {
    expect(tabFor(A, "tap")).toBe("pick");
    expect(tabFor({ LayerToggle: 2 }, "tap")).toBe("layer");
    expect(tabFor({ TriggerMacro: 0 } as Action, "tap")).toBe("behaviors");
    expect(tabFor({ Morse: 1 }, "tap")).toBe("behaviors");
    expect(tabFor("Transparent", "tap")).toBe("pick");
    expect(tabFor(null, "tap")).toBe("pick");
  });

  it("knows how a layer is switched; a layer held in On Hold is hold layer, tap key", () => {
    expect(layerChoice({ LayerOn: 3 }, "tap")).toEqual({ kind: "LayerOn", layer: 3 });
    expect(layerChoice({ LayerOn: 3 }, "hold")).toEqual({ kind: "HoldTap", layer: 3 });
    expect(layerChoice({ OneShotLayer: 1 }, "tap")).toEqual({ kind: "OneShotLayer", layer: 1 });
    expect(layerChoice(A, "tap")).toBeNull();
  });
});

describe("the tile that is the value", () => {
  const groups: TileGroup[] = [
    { id: "letters", name: "Letters", tiles: [keyTile("A", "A")] },
    { id: "modifiers", name: "Modifiers", tiles: [keyTile("LGui", "Left Win")] },
    { id: "special", name: "Special", tiles: [actionTile("transparent", "Same as below", "Transparent")] },
  ];

  it("is the same action", () => {
    expect(tileFor(groups, A)?.tile.id).toBe("key:A");
    expect(tileFor(groups, "Transparent")?.group.id).toBe("special");
  });

  it("is the key under a key with modifiers, and the modifier key for one modifier held", () => {
    expect(tileFor(groups, { KeyWithModifier: ["A", { ...noModifiers(), left_shift: true }] } as Action)?.tile.id).toBe("key:A");
    expect(tileFor(groups, gui)?.tile.id).toBe("key:LGui");
    expect(tileFor(groups, { Modifier: { ...noModifiers(), left_gui: true, left_alt: true } } as Action)).toBeNull();
  });

  it("is none for a value no tile is", () => {
    expect(tileFor(groups, { LayerOn: 1 })).toBeNull();
    expect(tileFor(groups, null)).toBeNull();
  });
});

describe("the modifier chips for the value", () => {
  it("are a key with modifiers' modifiers, on its side", () => {
    expect(chipsFor({ KeyWithModifier: ["F4", { ...noModifiers(), left_alt: true }] } as Action)).toEqual({ side: "left", armed: ["alt"] });
    expect(chipsFor({ KeyWithModifier: ["A", { ...noModifiers(), right_ctrl: true, right_shift: true }] } as Action)).toEqual({ side: "right", armed: ["ctrl", "shift"] });
    expect(chipsFor(A)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { GLOVE80_ADD_ONS, GO60_ADD_ONS, addOnKinds, drawnAddOns, fittedAddOns, readModules, withPlace, writeModules } from "./add-ons";
import { GLOVE80_GLIDE_CENTERS } from "./glove80-geometry";

const [left, right] = GLOVE80_ADD_ONS;

describe("add-ons", () => {
  it("are fitted when built in, or when the layout turns their module on", () => {
    expect(fittedAddOns(GO60_ADD_ONS, []).map(({ id }) => id)).toEqual(["left-touchpad", "right-touchpad"]);
    expect(fittedAddOns(GLOVE80_ADD_ONS, [])).toEqual([]);
    expect(fittedAddOns(GLOVE80_ADD_ONS, ["rh-cirque"])).toEqual([right]);
    expect(fittedAddOns(GLOVE80_ADD_ONS, ["cirque"])).toEqual([left, right]);
    expect(addOnKinds(GLOVE80_ADD_ONS, ["lh-cirque"])).toEqual(["pointing"]);
    expect(addOnKinds(GLOVE80_ADD_ONS, [])).toEqual([]);
  });

  it("turn one side on or off, keeping the other and any module the board does not know", () => {
    expect(withPlace(GLOVE80_ADD_ONS, ["other"], right, true)).toEqual(["rh-cirque", "other"]);
    expect(withPlace(GLOVE80_ADD_ONS, ["rh-cirque", "lh-cirque"], right, false)).toEqual(["lh-cirque"]);
    expect(withPlace(GLOVE80_ADD_ONS, ["cirque"], left, false)).toEqual(["rh-cirque"]);
    expect(withPlace(GO60_ADD_ONS, [], GO60_ADD_ONS[0], false)).toEqual([]);
  });

  it("draw a fitted module where GLIDE draws it, inside the Glove80's thumb clusters and clear of every key", () => {
    expect(drawnAddOns(GLOVE80_ADD_ONS, [])).toEqual([]);
    expect(drawnAddOns(GLOVE80_ADD_ONS, ["lh-cirque"])).toEqual([{ id: "left-touchpad", label: "Left touchpad", x: 7.2, y: 3.8, radius: 1 }]);
    expect(drawnAddOns(GLOVE80_ADD_ONS, ["cirque"]).map(({ x }) => x)).toEqual([7.2, 10.7]);
    for (const pad of drawnAddOns(GLOVE80_ADD_ONS, ["cirque"])) {
      // No key's centre inside the pad: it sits in the gap between the halves.
      expect(GLOVE80_GLIDE_CENTERS.every(([x, y]) => Math.hypot(x - pad.x, y - pad.y) > pad.radius)).toBe(true);
    }
    // The Go60's built-in pads are its own pointing devices, which carry the firmware's ids.
    expect(drawnAddOns(GO60_ADD_ONS, [])).toEqual([]);
  });

  it("read and write MoErgo's hardware_modules", () => {
    expect(readModules(" lh-cirque, rh-cirque ,")).toEqual(["lh-cirque", "rh-cirque"]);
    expect(readModules(undefined)).toEqual([]);
    expect(writeModules(["lh-cirque", "rh-cirque"])).toBe("lh-cirque,rh-cirque");
  });
});

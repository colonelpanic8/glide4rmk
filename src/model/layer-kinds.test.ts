import { describe, expect, it } from "vitest";
import type { Action } from "./action-types";
import { LAYER_ACTION_KIND_IDS, LAYER_KIND_IDS, layerAction, layerActionOf } from "./layer-kinds";

describe("layer switch kinds", () => {
  it("never offers DefaultLayer or PersistentDefaultLayer", () => {
    for (const ids of [LAYER_KIND_IDS, LAYER_ACTION_KIND_IDS]) {
      expect(ids).not.toContain("DefaultLayer");
      expect(ids).not.toContain("PersistentDefaultLayer");
    }
  });

  it("omits whole-key HoldTap from single-action layer switches", () => {
    expect(LAYER_KIND_IDS).toContain("HoldTap");
    expect(LAYER_ACTION_KIND_IDS).not.toContain("HoldTap");
    expect(LAYER_ACTION_KIND_IDS).toEqual(["LayerOn", "OneShotLayer", "LayerToggle", "LayerToggleOnly"]);
  });

  it("builds and reads back every offered single-action layer switch", () => {
    for (const kind of LAYER_ACTION_KIND_IDS) {
      const action = layerAction(kind, 3);
      expect(action).toEqual({ [kind]: 3 });
      expect(layerActionOf(action)).toEqual({ kind, layer: 3 });
    }
  });

  it("returns null for non-layer actions and unoffered default-layer switches", () => {
    expect(layerActionOf("No")).toBeNull();
    expect(layerActionOf({ Key: { Hid: "A" } } as Action)).toBeNull();
    expect(layerActionOf({ DefaultLayer: 1 } as Action)).toBeNull();
    expect(layerActionOf({ PersistentDefaultLayer: 1 } as Action)).toBeNull();
  });
});

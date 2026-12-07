import { describe, expect, it } from "vitest";
import { layerShares, needsRoom, oneCellPerKey, overBudgetMessage, overBy, sceneBudget, withLayerCells } from "./scene-budget";

const cells = (layer: number, count: number) => Array.from({ length: count }, (_, led_id) => ({ layer, led_id }));
const names = [{ name: "Base" }, { name: "Lower" }, { name: "" }, { name: "Magic" }];

describe("the scene-cell budget", () => {
  const budget = sceneBudget([...cells(3, 44), ...cells(0, 80), ...cells(1, 80)], 160);

  it("counts each layer's cells against the one table", () => {
    expect(budget).toEqual({
      capacity: 160,
      used: 204,
      layers: [
        { layer: 0, cells: 80 },
        { layer: 1, cells: 80 },
        { layer: 3, cells: 44 },
      ],
    });
    expect(overBy(budget)).toBe(44);
    expect(overBy(sceneBudget(cells(0, 160), 160))).toBe(0);
  });

  it("replaces one layer's share, as putting lights on it does", () => {
    const put = withLayerCells(budget, 1, 36);
    expect(put.used).toBe(160);
    expect(put.layers).toContainEqual({ layer: 1, cells: 36 });
    expect(withLayerCells(budget, 3, 0).layers.map((entry) => entry.layer)).toEqual([0, 1]);
    expect(withLayerCells(sceneBudget([], 160), 2, 10).layers).toEqual([{ layer: 2, cells: 10 }]);
  });

  it("names the layers that hold the cells, most first, and how to free them", () => {
    expect(layerShares(budget, names)).toBe("Base (80), Lower (80) and Magic (44)");
    expect(layerShares(sceneBudget(cells(2, 5), 160), names)).toBe("Layer 2 (5)");
    expect(overBudgetMessage(budget, names)).toBe(
      "These lights don't fit: the layout would need 204 scene cells and the keyboard holds 160, all layers together. " +
        "Used by Base (80), Lower (80) and Magic (44): clear a layer's lights, or light fewer keys, to free 44.",
    );
  });

  it("asks for room only for a change that adds cells beyond the capacity", () => {
    const over = sceneBudget([...cells(0, 80), ...cells(1, 80), ...cells(3, 44)], 160);
    expect(needsRoom(over, withLayerCells(over, 3, 0))).toBe(false);
    expect(needsRoom(over, withLayerCells(over, 3, 10))).toBe(false);
    expect(needsRoom(over, withLayerCells(over, 3, 45))).toBe(true);
    const full = sceneBudget([...cells(0, 80), ...cells(1, 80)], 160);
    expect(needsRoom(full, withLayerCells(full, 2, 1))).toBe(true);
    expect(needsRoom(full, withLayerCells(full, 1, 80))).toBe(false);
  });

  // The firmware's rule (rmk lighting/standard/scenes.rs, SceneTable): "Cells
  // are unique per `(layer, slot)`": one key's light on one layer is one cell.
  it("counts one cell per key and layer, as the keyboard stores them", () => {
    const twice = [{ layer: 0, led_id: 7 }, { layer: 0, led_id: 7 }, { layer: 1, led_id: 7 }];
    expect(sceneBudget(twice, 160)).toEqual({
      capacity: 160,
      used: 2,
      layers: [
        { layer: 0, cells: 1 },
        { layer: 1, cells: 1 },
      ],
    });
  });

  it("keeps the last light given for a key on a layer", () => {
    const red = { layer: 0, led_id: 7, effect: "red" };
    const blue = { layer: 0, led_id: 7, effect: "blue" };
    const other = { layer: 1, led_id: 7, effect: "red" };
    expect(oneCellPerKey([red, other, blue])).toEqual([other, blue]);
    const unique = [red, other];
    expect(oneCellPerKey(unique)).toEqual(unique);
  });
});

import { describe, expect, it } from "vitest";
import { withTailorKey } from "../test/tailorkey";
import { buildKeyReport, keyReportJson } from "./key-report";

describe("a key's report, on TailorKey", () => {
  it("names a home-row mod's hold and the timing profile it uses", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const report = buildKeyReport(state(), bundle.caps.num_cols, { layer: 0, row: 3, col: 1, address: "LH-C5R4" });
      expect(report.layer).toEqual({ index: 0, name: "Base" });
      expect(report.offset).toBe(3 * 14 + 1);
      expect(report.address).toBe("LH-C5R4");
      expect(report.action).toMatchObject({ TapHold: [{ Key: { Hid: "A" } }, { Modifier: { left_gui: true } }, 3] });
      expect(report.slots.kind).toBe("slots");
      expect(report.timing?.source).toMatchObject({ kind: "profile", index: 3, name: "HRM_pinky_v1_TK" });
      expect(report.behaviors).toEqual([expect.objectContaining({ kind: "profile", index: 3, name: "HRM_pinky_v1_TK" })]);
      expect(report.reachedFrom).toEqual([]);
    });
  });

  it("lists the tap pattern a key hands over to, and the fork that changes it", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const report = buildKeyReport(state(), bundle.caps.num_cols, { layer: 0, row: 0, col: 6 });
      expect(report.action).toEqual({ Morse: 2 });
      expect(report.behaviors.map((used) => `${used.kind} ${used.index}`)).toEqual(["morse 2", "fork 0"]);
    });
  });

  it("lists the combos a key is part of on its layer, not on others", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const onBase = buildKeyReport(state(), bundle.caps.num_cols, { layer: 0, row: 0, col: 12 });
      expect(onBase.combos.map((entry) => entry.index)).toContain(0);
      expect(onBase.combos.map((entry) => entry.index)).not.toContain(1);
    });
  });

  it("says which keys reach a layer, and the layers a key turns on", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const cols = bundle.caps.num_cols;
      const thumb = buildKeyReport(state(), cols, { layer: 0, row: 3, col: 6 });
      expect(thumb.layers).toEqual([4]);
      const onCursor = buildKeyReport(state(), cols, { layer: 4, row: 3, col: 1 });
      expect(onCursor.layer.name).toBe("Cursor");
      expect(onCursor.reachedFrom).toContainEqual(expect.objectContaining({ layer: 0, row: 3, col: 6 }));
    });
  });

  it("gives the key's light on its layer, and JSON with the wire values", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const led = bundle.model.keys.find((key) => key.row === 3 && key.col === 1)?.ledId;
      const report = buildKeyReport(state(), bundle.caps.num_cols, { layer: 0, row: 3, col: 1, led });
      expect(led).toBeDefined();
      const json = JSON.parse(keyReportJson(report)) as { action: unknown; layer: { name: string } };
      expect(json.layer.name).toBe("Base");
      expect(json.action).toEqual(report.action);
    });
  });
});

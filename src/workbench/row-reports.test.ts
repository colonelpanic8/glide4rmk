import { describe, expect, it } from "vitest";
import type { ComboDefinition, KeyAction, MacroOp, MorseProfileEntry } from "../model/action-types";
import { emptyMorseProfile } from "../model/slots";
import { glove80Board } from "../session/mock/glove80";
import { withTestWorkbench } from "../test/harness";
import { withTailorKey } from "../test/tailorkey";
import { buildBehaviorReport, buildComboReport, buildLayerReport, rowReportJson } from "./row-reports";

const hid = (code: string) => ({ Key: { Hid: code } }) as Extract<KeyAction, { Single: unknown }>["Single"];

describe("row reports on TailorKey", () => {
  it("builds a layer report with counts, activators, reached layers, behaviors and combos", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const cols = bundle.caps.num_cols;
      const base = buildLayerReport(state(), cols, 0);
      expect(base.index).toBe(0);
      expect(base.name).toBe("Base");
      expect(base.isDefault).toBe(true);
      expect(base.reachable).toBe(true);
      expect(base.boundKeys).toBeGreaterThan(50);
      expect(base.layersReached.map((layer) => layer.index)).toContain(4);
      expect(base.behaviors).toContainEqual(expect.objectContaining({ kind: "profile", index: 3, name: "HRM_pinky_v1_TK" }));
      expect(base.behaviors).toContainEqual(expect.objectContaining({ kind: "morse", index: 2 }));
      expect(base.behaviors).toContainEqual(expect.objectContaining({ kind: "fork", index: 0 }));
      expect(base.combos.length).toBeGreaterThan(0);

      const cursor = buildLayerReport(state(), cols, 4);
      expect(cursor.name).toBe("Cursor");
      expect(cursor.isDefault).toBe(false);
      expect(cursor.reachable).toBe(true);
      expect(cursor.activators).toContainEqual(expect.objectContaining({ kind: "cell", layer: 0, row: 3, col: 6 }));

      const parsed = JSON.parse(rowReportJson(cursor)) as { name: string; index: number };
      expect(parsed).toMatchObject({ index: 4, name: "Cursor" });
    });
  });

  it("builds a combo report across grouped layer slots with timeout and triggers", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const cols = bundle.caps.num_cols;
      const report = buildComboReport(state(), cols, 0);
      expect(report.index).toBe(0);
      expect(report.slots.length).toBeGreaterThanOrEqual(2);
      expect(report.layers?.map((layer) => layer.name)).toEqual(["Base", "Autoshift"]);
      expect(report.timeoutMs).toBe(50);
      expect(report.output).not.toBe("No");
      expect(report.match === "positions" ? report.positions.length : report.actions.length).toBeGreaterThanOrEqual(2);

      const parsed = JSON.parse(rowReportJson(report)) as { index: number; timeoutMs: number };
      expect(parsed).toMatchObject({ index: 0, timeoutMs: 50 });
    });
  });

  it("builds behavior reports for macro, morse, fork and profile with usage", async () => {
    await withTailorKey(async (_io, state, _env, bundle) => {
      const cols = bundle.caps.num_cols;

      const macro = buildBehaviorReport(state(), cols, "macros", 0);
      expect(macro.kind).toBe("macros");
      if (macro.kind === "macros") {
        expect(macro.steps.length).toBeGreaterThan(0);
        expect(macro.ops.length).toBeGreaterThan(0);
      }

      const morse = buildBehaviorReport(state(), cols, "morse", 2);
      expect(morse.kind).toBe("morse");
      if (morse.kind === "morse") {
        expect(morse.morse.actions.length).toBeGreaterThan(0);
        expect(morse.use).toBe("used");
        expect(morse.usedBy).toContainEqual(expect.objectContaining({ kind: "cell", layer: 0, row: 0, col: 6 }));
      }

      const fork = buildBehaviorReport(state(), cols, "forks", 0);
      expect(fork.kind).toBe("forks");
      if (fork.kind === "forks") {
        expect(fork.uses).toBeNull();
        expect(fork.use).toBe("used");
        expect(fork.triggerBound).toBe(true);
        expect(fork.fork.trigger).toEqual({ Morse: 2 });
      }

      const profile = buildBehaviorReport(state(), cols, "profiles", 3);
      expect(profile.kind).toBe("profiles");
      if (profile.kind === "profiles") {
        expect(profile.name).toBe("HRM_pinky_v1_TK");
        expect(profile.use).toBe("used");
        expect(profile.usedBy).toContainEqual(expect.objectContaining({ kind: "cell", layer: 0, row: 3, col: 1 }));
      }
    });
  });
});

describe("row reports edge cases", () => {
  it("reports unreachable layers, position combos, unused behaviors and hold-trigger keys", async () => {
    const fast: MorseProfileEntry = { index: 1, name: "Fast", profile: { ...emptyMorseProfile(), hold_timeout_ms: 150 } };
    const macroRunsNext: MacroOp[] = [{ Tap: { TriggerMacro: 1 } as never }];
    const macroPlain: MacroOp[] = [{ Tap: hid("A") as never }];
    const posCombo: ComboDefinition = {
      Positions: {
        positions: [
          { row: 1, col: 1 },
          { row: 1, col: 2 },
        ],
        output: { Single: { TriggerMacro: 0 } } as KeyAction,
        layers: 0xffffffff,
      },
    };
    await withTestWorkbench(
      {
        ...glove80Board,
        seedMacros: [macroRunsNext, macroPlain, macroPlain],
        seedMorseProfiles: [fast],
        seedCombos: [posCombo],
        seedHoldTriggerPositions: [{ profile: 1, row: 3, col: 10 }],
      },
      { mode: "draft" },
      async ({ state, bundle }) => {
        const cols = bundle.caps.num_cols;

        const combo = buildComboReport(state(), cols, 0);
        expect(combo.match).toBe("positions");
        expect(combo.positions).toEqual([
          { row: 1, col: 1 },
          { row: 1, col: 2 },
        ]);
        expect(combo.layers).toBeNull();
        expect(combo.behaviors).toContainEqual(expect.objectContaining({ kind: "macro", index: 0 }));
        expect(combo.behaviors).toContainEqual(expect.objectContaining({ kind: "macro", index: 1 }));

        const unused = buildBehaviorReport(state(), cols, "macros", 2);
        expect(unused.use).toBe("unused");
        expect(unused.usedBy).toEqual([]);

        const profile = buildBehaviorReport(state(), cols, "profiles", 1);
        expect(profile.kind).toBe("profiles");
        if (profile.kind === "profiles") {
          expect(profile.holdTriggers).toEqual([{ row: 3, col: 10 }]);
        }

        // On glove80Board, initialDefaultLayer is 1 (Lower): layer 0 (Base) has no activators and layer 3 (Games) is only activated from Base.
        const baseUnreachable = buildLayerReport(state(), cols, 0);
        expect(baseUnreachable.reachable).toBe(false);
        expect(baseUnreachable.activators).toEqual([]);
        const gamesUnreachable = buildLayerReport(state(), cols, 3);
        expect(gamesUnreachable.reachable).toBe(false);
        expect(gamesUnreachable.activators).toContainEqual(expect.objectContaining({ kind: "cell", layer: 0 }));
      },
    );
  });
});

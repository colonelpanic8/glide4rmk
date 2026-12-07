import { describe, expect, it } from "vitest";
import { withTestWorkbench } from "../test/harness";
import { glove80Board } from "../session/mock/glove80";
import { plain36Board } from "../session/mock/plain36";
import { lightingReport } from "./lighting-report";

describe("the lighting report for the firmware team", () => {
  it("names the board, the firmware, its effects, the cell limit and use, and each half's LEDs and cells", async () => {
    await withTestWorkbench(glove80Board, { mode: "draft" }, async ({ bundle, state, io }) => {
      io.setLayerLights(0, [{ led_id: 0, effect: { Solid: { color: { r: 0, g: 0, b: 255 } } }, ttl_ms: undefined }]);
      const stored = state().base.scenes.length;
      const line = lightingReport(bundle, state());
      expect(line).toMatch(/^GLIDE4RMK lighting: board Glove80 \(glove80\); transport mock; firmware "[^"]+"; RMK \d+\.\d+\.\d+; Rynk \d+\.\d+; /);
      expect(line).toContain("effects 13, Custom yes, programs up to 1024 bytes");
      expect(line).toContain(`scene cells ${stored} stored of 160, ${stored + 1} wanted`);
      expect(line).toMatch(/left half 40 LEDs, \d+ stored cells; right half 40 LEDs, \d+ stored cells; firmware version from the central half only$/);
      expect(line).not.toContain("\n");
    });
  });

  it("says Custom is missing on a build without it", async () => {
    const pack = glove80Board.extensionEffects!;
    const board = { ...glove80Board, extensionEffects: { ...pack, effects: pack.effects.filter((name) => name !== "Custom"), programs: false } };
    await withTestWorkbench(board, { mode: "draft" }, async ({ bundle, state }) => {
      expect(lightingReport(bundle, state())).toContain("effects 12, Custom no, programs no");
    });
  });

  it("on the Go60 file: its board, 160 cells and 30 LEDs a half", async () => {
    await withTestWorkbench({ fixture: "go60-magic" }, { mode: "draft" }, async ({ bundle, state }) => {
      const line = lightingReport(bundle, state());
      expect(line).toContain("board Go60 (go60)");
      expect(line).toMatch(/scene cells \d+ stored of 160/);
      expect(line).toMatch(/left half 30 LEDs, \d+ stored cells; right half 30 LEDs/);
    });
  });

  for (const [name, board] of [
    ["the plain 36", plain36Board],
    ["a Glove80 file without lighting", { fixture: "plain" as const, board: { lighting: false, pointing: false } }],
  ] as const) {
    it(`says what is missing on ${name}`, async () => {
      await withTestWorkbench(board, { mode: "draft" }, async ({ bundle, state }) => {
        const line = lightingReport(bundle, state());
        expect(line).toContain("effects none");
        expect(line).toContain("scene cells none");
      });
    });
  }
});

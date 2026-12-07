import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { initSync } from "../vendor/moergo-config-wasm/moergo_config_wasm";
import { initSync as initRynkSync } from "../vendor/rynk-wasm/rynk_wasm";
import { loadCatalog, parseDocument } from "../config/document";
import { exportChecked, readImport } from "../config/transfer";
import { mockProvider, storedSegmentsOf } from "../session/mock/board";
import { plain36Board } from "../session/mock/plain36";
import { openOfflineDocument } from "../session/offline/document";
import { openOfflineGlove80 } from "../session/offline/glove80";
import type { RynkSession } from "../session/types";
import { fixtureText, withTestWorkbench } from "../test/harness";
import { behaviorOf } from "../model/wanted";

beforeAll(() => {
  initSync({ module: readFileSync("src/vendor/moergo-config-wasm/moergo_config_wasm_bg.wasm") });
  initRynkSync({ module: readFileSync("src/vendor/rynk-wasm/rynk_wasm_bg.wasm") });
});

// The keyboard reports its prior-idle time twice, in the timing and in the
// options; a TOML file keeps it once. A time of 0 (off) must come back as 0.
// Layout files are for MoErgo boards, so the plain 36 has no file to save.
const BOARDS: [name: string, open: () => Promise<RynkSession>, files: boolean][] = [
  ["the plain 36", () => mockProvider(plain36Board).connect(), false],
  ["the plain fixture", async () => openOfflineDocument(fixtureText("plain"), { lighting: false, pointing: false }).session, true],
  ["the Glove80", async () => openOfflineGlove80(), true],
];

describe.each(BOARDS)("a prior-idle time of 0 on %s", (_name, open, files) => {
  it("is reported the same in the timing and the options, whichever is written", async () => {
    const session = await open();
    await session.behavior.setOptions({ ...(await session.behavior.options()), morse_prior_idle_ms: 45 });
    expect((await session.behavior.get()).morse_prior_idle_time_ms).toBe(45);
    await session.behavior.set({ ...(await session.behavior.get()), morse_prior_idle_time_ms: 0 });
    expect((await session.behavior.options()).morse_prior_idle_ms).toBe(0);
    await session.close();
  });

  it.runIf(files)("survives a TOML file: saved, read back and imported, it stays 0 and nothing is stored", async () => {
    const session = await open();
    await session.behavior.set({ ...(await session.behavior.get()), morse_prior_idle_time_ms: 0 });
    await withTestWorkbench(session, { mode: "live" }, async ({ bundle, io, state }) => {
      expect(behaviorOf(state())?.morse_prior_idle_time_ms).toBe(0);
      const catalog = await loadCatalog(session, state(), bundle.extensionEffectNames, bundle.extensionPaletteNames);
      const { text, check } = exportChecked(state(), catalog, "toml", undefined, [], bundle.topology);
      expect(check).toMatchObject({ ok: true });
      const behaviors = parseDocument(text, catalog).snapshot.behaviors;
      expect(behaviors?.config?.morse_prior_idle_time_ms).toBe(0);
      expect(behaviors?.options?.morse_prior_idle_ms).toBe(0);

      const stored = storedSegmentsOf(session);
      const { layout, written } = await io.importLayout(readImport({ text, bundle, state: state(), catalog }));
      expect(written).toEqual({ ok: true });
      expect(layout).toMatchObject({ changedKeys: 0, applied: [] });
      expect(storedSegmentsOf(session)).toBe(stored);
      expect((await session.behavior.get()).morse_prior_idle_time_ms).toBe(0);
    });
  });
});

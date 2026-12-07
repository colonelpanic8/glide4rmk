// A hold-tap's quick tap or prior idle set to -1, ZMK's "off", in MoErgo JSON.
// MoErgo's schema allows it, GLIDE writes `quickTapMs: -1` on every hold-tap its
// key editor makes, and the Ignition layouts carry one; such a file must open,
// and save as what it meant.

import { describe, expect, it } from "vitest";
import { exportChecked } from "./transfer";
import { loadCatalog, parseDocument, renderDocument } from "./document";
import { openOfflineDocument } from "../session/offline/document";
import { offlineCatalog } from "../session/offline/board";
import { fixtureText, withTestWorkbench } from "../test/harness";

const FILES = ["glove80-ignition", "go60-ignition"] as const;

/** The file's first hold-tap. */
const holdTapOf = (text: string) => (JSON.parse(text) as { holdTaps: Array<Record<string, unknown>> }).holdTaps[0];

describe.each(FILES)("%s", (name) => {
  const text = fixtureText(name);

  it("opens on its own board, as the app opens it", () => {
    const opened = openOfflineDocument(text);
    expect(opened.parsed?.format).toBe("moergo-json");
    expect(holdTapOf(text).quickTapMs).toBe(-1);
  });

  it("opens with prior idle at -1 too", () => {
    const document = JSON.parse(text) as { holdTaps: Array<Record<string, unknown>> };
    document.holdTaps[0].requirePriorIdleMs = -1;
    expect(() => openOfflineDocument(JSON.stringify(document))).not.toThrow();
  });

  it("reads quick tap -1 as off, as 0 is", () => {
    const catalog = offlineCatalog(openOfflineDocument(text).board);
    const zero = JSON.stringify({ ...JSON.parse(text), holdTaps: [{ ...holdTapOf(text), quickTapMs: 0 }] });
    expect(parseDocument(text, catalog).snapshot).toEqual(parseDocument(zero, catalog).snapshot);
  });

  it("reads prior idle -1 as not set, as a file that leaves it out", () => {
    const catalog = offlineCatalog(openOfflineDocument(text).board);
    const { requirePriorIdleMs: _, ...unset } = holdTapOf(text);
    const off = JSON.stringify({ ...JSON.parse(text), holdTaps: [{ ...holdTapOf(text), requirePriorIdleMs: -1 }] });
    const left = JSON.stringify({ ...JSON.parse(text), holdTaps: [unset] });
    expect(parseDocument(off, catalog).snapshot).toEqual(parseDocument(left, catalog).snapshot);
  });

  it("saves as MoErgo JSON that opens again as what was saved, with quick tap still off", async () => {
    await withTestWorkbench({ fixture: name }, { mode: "draft" }, async ({ state, bundle, session }) => {
      const catalog = await loadCatalog(session, state(), bundle.extensionEffectNames, bundle.extensionPaletteNames);
      const saved = exportChecked(state(), catalog, "moergo-json", text, [], bundle.topology);
      expect(saved.check).toEqual({ ok: true });
      const quickTap = holdTapOf(saved.text).quickTapMs;
      expect(typeof quickTap === "number" && quickTap <= 0).toBe(true);
      // Open → save → open → save: the second save writes the same file.
      const again = openOfflineDocument(saved.text);
      expect(renderDocument(again.parsed!.snapshot, catalog, "moergo-json", saved.text)).toBe(saved.text);
    });
  });
});

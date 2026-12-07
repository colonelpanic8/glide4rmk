// @vitest-environment happy-dom
// "Make default" is never offered (layer-kinds.ts): bound to a key it can lock
// you out. A layout that already has such a key still opens, shows it, saves it
// back and lets you replace it.

import { describe, expect, it } from "vitest";
import { exportDocument } from "../../config/transfer";
import { offlineGlove80Catalog } from "../../session/offline/glove80";
import { openOfflineDocument } from "../../session/offline/document";
import { fixtureText } from "../../test/harness";
import { key } from "../../test/image";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { VOICES, speak } from "../../test/voices";
import { KeyEditor } from "./KeyEditor";
import { KeymapCenter } from "./KeymapCenter";
import { termFor } from "../terms";
import { LAYER_ACTION_KINDS, LAYER_KINDS } from "./layer-kinds";

/** The canvas and the key editor below it, as the workbench shows them. */
const Keymap = () => (
  <>
    <KeymapCenter />
    <KeyEditor />
  </>
);

/** The plain Glove80 with its first key (F1) bound to "make layer 1 the default". */
const withDefaultKey = () => fixtureText("plain").replace("KC_F1 ", "DF(1) ");

async function onKey(page: Mounted, row: number, col: number) {
  await page.dispatch({ type: "uiLayer", layer: 0 });
  await page.click(page.canvasKey(row, col));
}

describe("Make default", () => {
  it("is not among the ways to switch a layer", () => {
    for (const kinds of [LAYER_KINDS, LAYER_ACTION_KINDS]) {
      expect(kinds.map((kind) => kind.id)).not.toContain("DefaultLayer");
      expect(kinds.map((kind) => kind.id)).not.toContain("PersistentDefaultLayer");
    }
  });

  for (const voice of VOICES) {
    it(`cannot be picked in Switch Layer (${voice})`, async () => {
      speak(voice);
      const page = await mountWorkbench(<Keymap />, { fixture: "plain", mode: "draft" });
      await onKey(page, 3, 1);
      await page.click(page.button("Switch Layer"));
      expect(page.shows(termFor("layerKind.LayerOn", voice))).toBe(true);
      expect(page.shows("Make default")).toBe(false);
      expect(page.shows(/starts on this layer/)).toBe(false);
      await page.unmount();
    });
  }

  it("a layout with such a key opens, shows it, saves it back and can replace it", async () => {
    const page = await mountWorkbench(<Keymap />, { board: openOfflineDocument(withDefaultKey()).session, mode: "draft" });
    expect(page.state().want.layers[0][0]).toEqual({ Single: { DefaultLayer: 1 } });
    expect(page.canvasKey(0, 0).textContent).toMatch(/DF1|Lower/);
    expect(exportDocument(page.state(), offlineGlove80Catalog(), "toml")).toContain("DF(1)");
    await page.bench.io.setKey(0, 0, 0, key("F1"));
    expect(page.state().want.layers[0][0]).toEqual(key("F1"));
    await page.unmount();
  });
});

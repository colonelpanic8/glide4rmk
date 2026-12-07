// @vitest-environment happy-dom
// Open with a layout open. Without a keyboard the file takes the place of the
// open one, as from the start menu, so the open file's layer count never limits
// it (TailorKey's 9 layers over the plain 3-layer Glove80). With a keyboard, the
// keyboard's limit stands and the report names the layers that do not fit.

import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { fixtureText, withTestWorkbench } from "../test/harness";
import { key } from "../test/image";
import { mountWorkbench, type Mounted } from "../test/mount";
import { glove80Board } from "../session/mock/glove80";
import { FileMenus } from "./FileMenus";
import { MessageHost } from "./messages/MessageHost";
import type { OpenFile } from "./transfer-actions";
import { loadCatalog, renderDocument, snapshotFromState } from "../config/document";

const tailorKey = () => new File([fixtureText("tailorkey")], "tailorkey.toml");

/** The top bar's Open and Save (with their report) and the app's messages. */
const Shell = () => (
  <>
    <FileMenus />
    <MessageHost />
  </>
);

/** Chooses `file` in Open's file picker. */
async function choose(page: Mounted, file: File) {
  const input = page.page.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.wait(0);
}

describe("Open, with no keyboard connected", () => {
  it("opens a file with more layers than the open one, as the start menu does", async () => {
    const openFile = vi.fn<OpenFile>(async () => {});
    const page = await mountWorkbench(<Shell />, { fixture: "plain", mode: "draft", openFile });
    expect(page.state().want.layers).toHaveLength(3);
    await choose(page, tailorKey());
    expect(openFile).toHaveBeenCalledWith(expect.objectContaining({ name: "tailorkey.toml" }));
    expect(page.shows(/Could not/)).toBe(false);
    // What the start menu opens: the file on its own board, with all its layers.
    await withTestWorkbench({ fixture: "tailorkey" }, { mode: "draft" }, async ({ state }) => {
      expect(state().want.layers).toHaveLength(9);
    });
  });

  it("asks first when the open layout was changed, and keeps it on No", async () => {
    const openFile = vi.fn<OpenFile>(async () => {});
    const page = await mountWorkbench(<Shell />, { fixture: "plain", mode: "draft", openFile });
    await page.bench.io.setKey(0, 0, 0, key("A"));
    await choose(page, tailorKey());
    expect(page.shows("Open tailorkey.toml?")).toBe(true);
    await page.click(page.button("Cancel"));
    expect(openFile).not.toHaveBeenCalled();
    expect(page.state().want.layers[0][0]).toEqual(key("A"));
    await choose(page, tailorKey());
    const go = [...page.page.querySelectorAll("dialog button, [role=dialog] button")].find((button) => button.textContent === "Open the file");
    await page.click(go!);
    expect(openFile).toHaveBeenCalledOnce();
  });

  it("reports a file that will not open and keeps the open one", async () => {
    const openFile = vi.fn<OpenFile>(async () => {
      throw new Error("this layout has 60 keys a layer; a Glove80 has 80");
    });
    const page = await mountWorkbench(<Shell />, { fixture: "plain", mode: "draft", openFile });
    await choose(page, tailorKey());
    expect(page.shows("Could not open tailorkey.toml")).toBe(true);
    expect(page.shows("60 keys a layer")).toBe(true);
    expect(page.state().want.layers).toHaveLength(3);
  });
});

describe("Import, with a keyboard connected", () => {
  it("keeps the keyboard's limit and names the layers that do not fit", async () => {
    const openFile = vi.fn<OpenFile>(async () => {});
    const page = await mountWorkbench(<Shell />, { board: glove80Board, mode: "draft", openFile });
    const limit = page.bench.bundle.caps.num_layers;
    expect(limit).toBeLessThan(9);
    await choose(page, tailorKey());
    expect(openFile).not.toHaveBeenCalled();
    await page.until(() => page.shows("Could not import tailorkey.toml"), "the import's report");
    const report = page.page.textContent;
    expect(report).toContain(`this keyboard holds ${limit} layers and the file has 9`);
    expect(report).toContain("and Magic (8) do not fit");
    expect(report).toContain(`Delete ${9 - limit} layers from the file`);
  });
});

describe("Import of a file saved before blinks were clamped", () => {
  it("reads a blink's duty of 128 as 100 and says so in the report", async () => {
    const openFile = vi.fn<OpenFile>(async () => {});
    const page = await mountWorkbench(<Shell />, { board: glove80Board, mode: "draft", openFile });
    const { session, bundle } = page.bench;
    const catalog = await loadCatalog(session, page.state(), bundle.extensionEffectNames, bundle.extensionPaletteNames);
    const snapshot = snapshotFromState(page.state());
    const blink = (duty: number) => ({ layer: 0, led_id: 7, effect: { Blink: { color: { r: 255, g: 0, b: 0 }, period_ms: 600, phase_ms: 0, duty } } });
    snapshot.lighting!.scenes = [...snapshot.lighting!.scenes.filter(({ layer, led_id }) => layer !== 0 || led_id !== 7), blink(50)];
    const text = renderDocument(snapshot, catalog, "toml").replace("duty = 50", "duty = 128");
    await choose(page, new File([text], "old.toml"));
    await page.until(() => page.shows("Lit throughout, as the keyboard already showed it"), "the note on the blink");
    expect(page.shows("layer 0, LED 7")).toBe(true);
    expect(page.state().want.scenes).toContainEqual(blink(100));
    expect(openFile).not.toHaveBeenCalled();
  });
});

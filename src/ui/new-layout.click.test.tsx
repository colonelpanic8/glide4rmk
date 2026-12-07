// @vitest-environment happy-dom
// "New Glove80 layout" and "New Go60 layout" on the start screen open the
// board's template, exactly as that file opens from Open: the same layers,
// names, behaviors, lights and Magic layer; not a change (nothing to undo or
// send); and
// Save writes the template back as it is, in every format the board saves.

import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEW_LAYOUT_BOARDS } from "../config/document-board";
import { parseDocument } from "../config/document";
import { offlineCatalog, offlineTopology } from "../session/offline/board";
import { openOfflineDocument, openOfflineLayout, type OfflineWorkspace } from "../session/offline/document";
import type { RynkSession } from "../session/types";
import { withTestWorkbench } from "../test/harness";
import { draftOf } from "../workbench/draft/base";
import { mount, mountWorkbench, type Mounted } from "../test/mount";
import { ConnectScreen } from "./ConnectScreen";
import { FileMenus } from "./FileMenus";
import { ConnectionChip } from "./draft/ConnectionChip";
import { KeymapCenter } from "./keymap/KeymapCenter";
import { MessageHost } from "./messages/MessageHost";
import { SidePanel } from "./sidepanel/SidePanel";

/** The template each board's new layout is, as a file. */
const template = (board: string) => readFileSync(`src/model/boards/new-layouts/${board}.toml`, "utf8");

const Shell = () => (
  <>
    <FileMenus />
    <ConnectionChip />
    <SidePanel />
    <KeymapCenter />
    <MessageHost />
  </>
);

let downloads: { name: string; blob: Blob }[] = [];
let pending: Blob[] = [];
beforeEach(() => {
  downloads = [];
  pending = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    pending.push(blob as Blob);
    return "blob:layout";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, blob: pending.shift()! });
  });
});
afterEach(() => vi.restoreAllMocks());

/** Clicks "New <board> layout" on the start screen, and opens what the app opens for it. */
async function clickNew(name: string): Promise<{ session: RynkSession; workspace: OfflineWorkspace }> {
  let opened: ReturnType<typeof openOfflineLayout> | undefined;
  const start = mount(
    <ConnectScreen
      providers={[]}
      attempt={null}
      notice={null}
      offlineBusy={false}
      onConnect={() => {}}
      onOpenFile={() => {}}
      onNewFile={(board) => {
        opened = openOfflineLayout(board);
      }}
    />,
  );
  const button = [...start.page.querySelectorAll("button")].find((one) => one.textContent === `New ${name} layout`);
  expect(button, `the "New ${name} layout" button`).toBeDefined();
  button!.click();
  start.unmount();
  expect(opened, "what the button opened").toBeDefined();
  return opened!;
}

/** Clicks Save and waits for its download. */
async function save(page: Mounted) {
  await page.click(page.button("Save"));
  await page.until(() => downloads.length > 0, "the save");
  return downloads[0];
}

describe.each(NEW_LAYOUT_BOARDS.map((board) => [board.name, board] as const))("New %s layout", (_, { id, name }) => {
  it("opens the template as the file would open, with nothing to send", async () => {
    const { session, workspace } = await clickNew(name);
    const page = await mountWorkbench(<Shell />, { board: session, mode: "draft", connected: (bundle) => { bundle.workspace = workspace; } });
    const text = template(id);
    await withTestWorkbench(openOfflineDocument(text).session, { mode: "draft" }, async (file) => {
      expect(page.state().want).toEqual(file.state().want);
      expect(page.state().base).toEqual(file.state().base);
    });
    const names = parseDocument(text, offlineCatalog(id), offlineTopology(id)).snapshot.layer_names!.map((slot) => slot.name);
    for (const layer of names) expect(page.shows(layer), `the ${layer} layer`).toBe(true);
    // Opening is not a change: no step to undo (Open would ask before replacing
    // it), nothing in the draft, and a file has no Send.
    expect(page.state().history.past).toEqual([]);
    expect(draftOf(page.state()).changes).toEqual([]);
    expect(page.shows("File")).toBe(true);
    expect(page.shows("Review & send")).toBe(false);
  });

  it("saves the template as it is, as TOML, and the file opens again", async () => {
    const { session, workspace } = await clickNew(name);
    const page = await mountWorkbench(<Shell />, { board: session, mode: "draft", connected: (bundle) => { bundle.workspace = workspace; } });
    const saved = await save(page);
    expect(saved.name).toBe(`untitled-${id}-glide4rmk.toml`);
    expect(await saved.blob.text()).toBe(template(id));
    expect(openOfflineDocument(await saved.blob.text()).board).toBe(id);
  });
});

// @vitest-environment happy-dom
// GitHub / URL import from both the top bar's document tools (connected
// keyboard and offline file) and the start screen, in both voices.

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCatalog, renderDocument, snapshotFromState } from "../config/document";
import { glove80Board } from "../session/mock/glove80";
import { offlineGlove80Catalog } from "../session/offline/glove80";
import { openOfflineDocument, openOfflineLayout } from "../session/offline/document";
import { fixtureText } from "../test/harness";
import { key } from "../test/image";
import { mount, mountWorkbench, type Mounted } from "../test/mount";
import { speak, VOICES } from "../test/voices";
import { draftOf } from "../workbench/draft/base";
import { ConnectScreen } from "./ConnectScreen";
import { FileMenus } from "./FileMenus";
import { MessageHost } from "./messages/MessageHost";
import { termFor } from "./terms";
import type { LayoutSource, OpenFile } from "./transfer-actions";

const Shell = () => (
  <>
    <FileMenus />
    <MessageHost />
  </>
);

afterEach(() => {
  vi.restoreAllMocks();
});

function setUrlInput(root: ParentNode, value: string) {
  const input = root.querySelector<HTMLInputElement>('dialog input[type="url"]')!;
  expect(input, "the URL input").toBeTruthy();
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setValue.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  return input;
}

async function openUrlDialog(page: Mounted, moreButton: string) {
  await page.click(page.button(moreButton));
  const item = [...page.page.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) =>
    el.textContent?.includes("From GitHub or a link"),
  );
  expect(item, "the From GitHub or a link menu item").toBeDefined();
  await page.click(item!);
}

async function submitUrlDialog(page: Mounted, url: string) {
  await page.run(() => setUrlInput(page.page, url));
  const form = page.page.querySelector<HTMLFormElement>("dialog form")!;
  expect(form, "the URL import form").toBeTruthy();
  await page.run(() => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("GitHub / URL import from the top bar (connected keyboard)", () => {
  it("imports a public GitHub blob TOML into Draft through io and Guard", async () => {
    const page = await mountWorkbench(<Shell />, { board: glove80Board, mode: "draft" });
    const { session, bundle } = page.bench;
    const catalog = await loadCatalog(session, page.state(), bundle.extensionEffectNames, bundle.extensionPaletteNames);
    const snapshot = structuredClone(snapshotFromState(page.state()));
    snapshot.layers[0][0] = key("Q");
    const toml = renderDocument(snapshot, catalog, "toml");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(toml, { status: 200 }));
    const before = (await session.keymap.readAll())[0].actions[0];

    await openUrlDialog(page, "More ways to import");
    await submitUrlDialog(page, "https://github.com/moosylog/layouts/blob/main/travel.toml");

    await page.until(() => page.shows("Imported 1 key from travel.toml into the draft"), "the import report");
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://raw.githubusercontent.com/moosylog/layouts/main/travel.toml",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(page.page.querySelector("dialog")).toBeNull();
    expect(draftOf(page.state()).changes).toHaveLength(1);
    expect(page.state().want.layers[0][0]).toEqual(key("Q"));
    // Draft mode writes nothing to the keyboard until Send.
    expect((await session.keymap.readAll())[0].actions[0]).toEqual(before);
  });

  it("imports a public MoErgo JSON from a direct https URL", async () => {
    const page = await mountWorkbench(<Shell />, { board: glove80Board, mode: "draft" });
    const plain = openOfflineDocument(fixtureText("plain"));
    const snapshot = structuredClone(plain.parsed.snapshot);
    await plain.session.close();
    snapshot.layers[0][0] = key("W");
    const json = renderDocument(snapshot, offlineGlove80Catalog(), "moergo-json");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(json, { status: 200, headers: { "content-type": "application/json" } }),
    );

    await openUrlDialog(page, "More ways to import");
    await submitUrlDialog(page, "https://example.com/layouts/moergo.json");

    await page.until(() => page.shows(/Imported .* from moergo\.json/), "the JSON import report");
    expect(page.state().want.layers[0][0]).toEqual(key("W"));
  });

  it("shows validation and download errors inline so the user can fix the link and retry", async () => {
    const page = await mountWorkbench(<Shell />, { board: glove80Board, mode: "draft" });
    const { session, bundle } = page.bench;
    const catalog = await loadCatalog(session, page.state(), bundle.extensionEffectNames, bundle.extensionPaletteNames);
    const snapshot = structuredClone(snapshotFromState(page.state()));
    snapshot.layers[0][0] = key("E");
    const toml = renderDocument(snapshot, catalog, "toml");

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("Not Found", { status: 404 }))
      .mockResolvedValueOnce(new Response(toml, { status: 200 }));

    await openUrlDialog(page, "More ways to import");

    // 1. Invalid scheme fails synchronously before fetch.
    await submitUrlDialog(page, "ftp://example.com/bad.toml");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(page.shows(/only http:\/\/ and https:\/\//)).toBe(true);
    expect(page.page.querySelector("dialog")).not.toBeNull();

    // 2. HTTP 404 stays in the dialog with a consequence-first error.
    await submitUrlDialog(page, "https://example.com/missing.toml");
    await page.until(() => page.shows(/not found \(404\)/), "the 404 error");
    expect(page.page.querySelector("dialog")).not.toBeNull();

    // 3. Fixing the link and retrying succeeds.
    await submitUrlDialog(page, "https://example.com/fixed.toml");
    await page.until(() => page.shows("Imported 1 key from fixed.toml"), "the retry import");
    expect(page.state().want.layers[0][0]).toEqual(key("E"));
  });

  it("reports unparseable content via the transfer report without changing the layout", async () => {
    const page = await mountWorkbench(<Shell />, { board: glove80Board, mode: "draft" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("not = [valid toml", { status: 200 }));

    await openUrlDialog(page, "More ways to import");
    await submitUrlDialog(page, "https://example.com/broken.toml");

    await page.until(() => page.shows("Could not import broken.toml"), "the parse error report");
    expect(draftOf(page.state()).changes).toEqual([]);
  });
});

describe("GitHub / URL open from the top bar (offline file)", () => {
  it("opens the downloaded layout in place of the open one and asks first when edited", async () => {
    const openFile = vi.fn<OpenFile>(async () => {});
    const page = await mountWorkbench(<Shell />, { fixture: "plain", mode: "draft", openFile });
    const tailorKey = fixtureText("tailorkey");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(tailorKey, { status: 200 }));

    await page.bench.io.setKey(0, 0, 0, key("A"));
    await openUrlDialog(page, "More ways to open");
    await submitUrlDialog(page, "https://github.com/owner/repo/blob/main/tailorkey.toml");

    await page.until(() => page.shows("Open tailorkey.toml?"), "the replace confirmation");
    const confirm = [...page.page.querySelectorAll("dialog button")].find(
      (btn) => btn.textContent === "Open the file",
    );
    expect(confirm).toBeDefined();
    await page.click(confirm!);
    expect(openFile).toHaveBeenCalledWith({ name: "tailorkey.toml", text: tailorKey });
  });
});

describe("GitHub / URL open from the start screen", () => {
  it("downloads a GitHub blob TOML and hands it to onOpenFile so it opens offline", async () => {
    const plain = fixtureText("plain");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(plain, { status: 200 }));

    let received: LayoutSource | undefined;
    const tree = mount(
      <ConnectScreen
        providers={[]}
        attempt={null}
        notice={null}
        offlineBusy={false}
        onConnect={() => {}}
        onOpenFile={(source) => {
          received = source;
        }}
        onNewFile={() => {}}
      />,
    );
    try {
      const openLink = [...tree.page.querySelectorAll("button")].find((btn) =>
        btn.textContent?.includes("Open from link"),
      );
      expect(openLink, "Open from link button").toBeDefined();
      act(() => openLink!.click());

      act(() => {
        setUrlInput(tree.page, "https://github.com/owner/repo/blob/main/plain.toml");
      });
      const form = tree.page.querySelector<HTMLFormElement>("dialog form")!;
      await act(async () => {
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
      expect(received).toEqual({ name: "plain.toml", text: plain });
      const opened = openOfflineLayout(received as { name: string; text: string });
      expect(opened.workspace.name).toBe("plain.toml");
      await opened.session.close();
    } finally {
      tree.unmount();
    }
  });

  it.each(VOICES)("speaks the %s voice in the URL dialog", (voice) => {
    speak(voice);
    const tree = mount(
      <ConnectScreen
        providers={[]}
        attempt={null}
        notice={null}
        offlineBusy={false}
        onConnect={() => {}}
        onOpenFile={() => {}}
        onNewFile={() => {}}
      />,
    );
    try {
      const openLink = [...tree.page.querySelectorAll("button")].find((btn) =>
        btn.textContent?.includes("Open from link"),
      );
      act(() => openLink!.click());
      const text = tree.page.textContent ?? "";
      expect(text).toContain(termFor("urlImport.titleOpen", voice));
      expect(text).toContain(termFor("urlImport.label", voice));
      expect(text).toContain(termFor("urlImport.description", voice));
    } finally {
      tree.unmount();
    }
  });
});

// @vitest-environment happy-dom
// The crash screen (todo 23, as GLIDE's): a render error shows the error to
// copy and the layout as it was just before, downloaded as Save saves it.

import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseDocument } from "../config/document";
import { offlineGlove80Catalog } from "../session/offline/glove80";
import { glove80Board } from "../session/mock/glove80";
import { plain36Board } from "../session/mock/plain36";
import { key } from "../test/image";
import { mountWorkbench, type MountOptions } from "../test/mount";
import { VOICES } from "../test/voices";
import { CrashGuard } from "./CrashScreen";
import { MessageHost } from "./messages/MessageHost";
import { useWorkbench } from "./state";
import { DEFAULT_WORDING, setWording, termFor } from "./terms";
import { endWorkbench } from "./workbench-store";

let armed = false;
/** A screen that throws while rendering once armed, on the next render. */
function Bomb() {
  const { state } = useWorkbench();
  if (armed) throw new Error("boom in the keymap");
  return <p>{state.want.layers.length} layers</p>;
}

/** Ends the workbench's stores when it unmounts, as the app's Workbench does: the crash unmounts it. */
function Workbench({ children }: { children: ReactNode }) {
  useEffect(() => endWorkbench, []);
  return children;
}

/** The app's shell as main.tsx makes it: the guard around the screens, messages beside it. */
const Shell = () => (
  <>
    <CrashGuard>
      <Workbench>
        <Bomb />
      </Workbench>
    </CrashGuard>
    <MessageHost />
  </>
);

let downloads: Blob[] = [];
beforeEach(() => {
  armed = false;
  downloads = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    downloads.push(blob as Blob);
    return "blob:layout";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  // React reports a caught render error on the console; the screen is what is checked.
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  setWording(DEFAULT_WORDING);
});

/** Mounts the shell, changes key 0,0 on the base layer to A, then makes the render that shows B on 0,1 throw. */
async function crash(on: MountOptions) {
  const page = await mountWorkbench(<Shell />, on);
  expect(page.shows("Something went wrong")).toBe(false);
  await page.run(() => page.bench.io.setKey(0, 0, 0, key("A")));
  armed = true;
  await page.run(() => page.bench.io.setKey(0, 0, 1, key("B")));
  expect(page.page.querySelector('[data-testid="crash-screen"]')).not.toBeNull();
  return page;
}

const BOARDS: [name: string, on: MountOptions][] = [
  ["the Glove80", { board: glove80Board, mode: "draft" }],
  ["the plain fixture", { fixture: "plain", board: { lighting: false, pointing: false }, mode: "live" }],
];

describe.each(BOARDS)("a render error on %s", (_name, on) => {
  it.each(VOICES)("shows the error to copy and the layout to download, in the %s voice", async (wording) => {
    // The saved voice: a pill's choice ends with the workbench, and the crash ends it.
    setWording(wording);
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, userAgent: navigator.userAgent, clipboard: { writeText } });
    const page = await crash(on);
    expect(page.shows(termFor("crash.title", wording))).toBe(true);
    expect(page.shows(termFor("crash.kept", wording))).toBe(true);
    const details = page.page.querySelector("textarea")!.value;
    expect(details).toContain("boom in the keymap");
    expect(details).toContain("Where:");

    await page.click(page.button(termFor("crash.copy", wording)));
    expect(writeText).toHaveBeenCalledWith(details);
    expect(page.shows("Copied")).toBe(true);

    await page.click(page.button(termFor("crash.download", wording, { format: "TOML" })));
    await page.until(() => downloads.length === 1, "the layout's download");
    // The layout as it was before the error: Save's file, which opens again with the change in it.
    const saved = parseDocument(await downloads[0].text(), offlineGlove80Catalog()).snapshot;
    expect(saved.layers[0][0]).toEqual(key("A"));
    // Not the render that failed: B came with it.
    expect(saved.layers[0][1]).not.toEqual(key("B"));
    await page.until(() => page.shows(/Downloaded .*-glide4rmk\.toml/), "the download's note");
    vi.unstubAllGlobals();
  });
});

describe("a render error on the plain 36", () => {
  it.each(VOICES)("shows the error and Reload, with no layout file to offer, in the %s voice", async (wording) => {
    // The saved voice: a pill's choice ends with the workbench, and the crash ends it.
    setWording(wording);
    const page = await crash({ board: plain36Board, mode: "draft" });
    expect(page.shows(termFor("crash.nothingKept", wording))).toBe(true);
    expect(page.shows(termFor("crash.reload", wording))).toBe(true);
    expect([...page.page.querySelectorAll("button")].some((button) => button.textContent?.startsWith("Download"))).toBe(false);
  });
});

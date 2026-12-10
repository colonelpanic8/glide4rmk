// @vitest-environment happy-dom
// Read-only code dock beside the canvas: toggling from the top bar, showing
// the open layer's rendered TOML text, updating on layer switches and key
// edits, copying to the system clipboard, resizing, and falling back to Rynk
// notation on boards without layout files.

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { KeyAction } from "../../model/action-types";
import { plain36Board } from "../../session/mock/plain36";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { TopBar } from "../TopBar";
import { KeymapScreen } from "../Workbench";
import { setWording } from "../terms";

function KeymapWithBar() {
  return (
    <>
      <TopBar areas={[]} current="layout" onArea={() => {}} onKeymap={() => {}} />
      <KeymapScreen />
    </>
  );
}

const dock = (page: Mounted) => page.page.querySelector('[data-testid="code-dock"]');
const dockText = (page: Mounted) => page.page.querySelector('[data-testid="code-dock-text"]')?.textContent ?? "";
const dockLayer = (page: Mounted) => page.page.querySelector('[data-testid="code-dock-layer"]')?.textContent ?? "";
const toggleButton = (page: Mounted) => page.page.querySelector<HTMLButtonElement>('[data-testid="code-dock-toggle"]')!;

afterEach(() => {
  setWording("technical");
  vi.restoreAllMocks();
});

describe("read-only code dock", () => {
  it("toggles open and closed from the top bar, and closes from its own close button", async () => {
    const page = await mountWorkbench(<KeymapWithBar />, { fixture: "tailorkey", mode: "draft" });
    expect(dock(page)).toBeNull();
    expect(toggleButton(page).getAttribute("aria-pressed")).toBe("false");

    await page.click(toggleButton(page));
    expect(dock(page)).not.toBeNull();
    expect(toggleButton(page).getAttribute("aria-pressed")).toBe("true");

    await page.click(toggleButton(page));
    expect(dock(page)).toBeNull();
    expect(toggleButton(page).getAttribute("aria-pressed")).toBe("false");

    await page.click(toggleButton(page));
    expect(dock(page)).not.toBeNull();
    const closeBtn = page.page.querySelector<HTMLButtonElement>('button[aria-label="Close TOML code dock"]')!;
    await page.click(closeBtn);
    expect(dock(page)).toBeNull();
    await page.unmount();
  });

  it("shows the open layer's TOML section on TailorKey, updates when switching layers and editing keys, and copies", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const page = await mountWorkbench(<KeymapWithBar />, { fixture: "tailorkey", mode: "draft" });
    await page.dispatch({ type: "uiLayer", layer: 0 });
    await page.click(toggleButton(page));

    await page.until(() => dockText(page).includes("MT(KC_A,LGui,HRM_pinky_v1_TK)"), "layer 0 TOML");
    expect(dockLayer(page)).toBe("Base");
    expect(dockText(page)).toMatch(/^\[\[layer\]\]/);
    expect(dockText(page)).toContain('name = "Base"');
    expect(dockText(page)).not.toContain('name = "Cursor"');

    // Switching layers updates the dock immediately to the open layer.
    await page.dispatch({ type: "uiLayer", layer: 4 });
    expect(dockLayer(page)).toBe("Cursor");
    expect(dockText(page)).toContain('name = "Cursor"');
    expect(dockText(page)).toContain("MACRO(4)");
    expect(dockText(page)).not.toContain('name = "Base"');

    // Editing a key updates the rendered layer TOML.
    await page.dispatch({ type: "uiLayer", layer: 0 });
    await act(async () => {
      await page.bench.io.setKey(0, 0, 0, { Single: { Key: { Hid: "Space" } } } as KeyAction);
    });
    await page.until(() => dockText(page).includes("KC_SPC"), "edited key in layer TOML");

    // Copy sends the shown layer text to the system clipboard.
    await page.click(page.button("Copy layer TOML"));
    expect(write).toHaveBeenCalledWith(dockText(page));
    await page.unmount();
  });

  it("resizes with its separator handle and resets on double-click", async () => {
    const page = await mountWorkbench(<KeymapWithBar />, { fixture: "tailorkey", mode: "draft" });
    await page.click(toggleButton(page));
    const separator = page.page.querySelector<HTMLElement>('[role="separator"][aria-label="Code dock width"]')!;
    expect(separator).not.toBeNull();
    const initial = Number(separator.getAttribute("aria-valuenow"));
    await page.key("ArrowLeft", {}, separator);
    expect(Number(separator.getAttribute("aria-valuenow"))).toBe(initial + 16);
    act(() => {
      separator.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(Number(separator.getAttribute("aria-valuenow"))).toBe(380);
    await page.unmount();
  });

  it("falls back to Rynk notation on a board without layout files and updates when switching layers", async () => {
    const page = await mountWorkbench(<KeymapWithBar />, { board: plain36Board, mode: "draft" });
    await page.dispatch({ type: "uiLayer", layer: 0 });
    await page.click(toggleButton(page));

    expect(page.page.querySelector('[data-testid="code-dock-fallback"]')).not.toBeNull();
    expect(dockLayer(page)).toBe("Base");
    expect(dockText(page)).toContain("# Base");

    await page.dispatch({ type: "uiLayer", layer: 1 });
    expect(dockLayer(page)).toBe("Numbers");
    expect(dockText(page)).toContain("# Numbers");
    await page.unmount();
  });

  it("follows the friendly voice when switched", async () => {
    setWording("friendly");
    const page = await mountWorkbench(<KeymapWithBar />, { fixture: "tailorkey", mode: "draft" });
    expect(toggleButton(page).getAttribute("aria-label")).toBe("Layout file");
    await page.click(toggleButton(page));
    expect(dock(page)?.getAttribute("aria-label")).toBe("Layout file");
    expect(page.page.querySelector('button[aria-label="Close layout file dock"]')).not.toBeNull();
    await page.unmount();
  });
});

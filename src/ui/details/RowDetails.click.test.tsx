// @vitest-environment happy-dom
// Layer, combo and behavior details from each row's menu, on TailorKey (todo 25):
// each opens in the voice the app speaks, shows the RMK layout-file fragment,
// Friendly summary and JSON, copies the active view, and closes with Escape.

import { afterEach, describe, expect, it, vi } from "vitest";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { AllBehaviors } from "../behaviors/AllBehaviors";
import { BehaviorLibrary } from "../behaviors/BehaviorLibrary";
import { ComboList } from "../sidepanel/ComboList";
import { SidePanel } from "../sidepanel/SidePanel";
import { setWording } from "../terms";

const dialog = (page: Mounted, id: string) => page.page.querySelector(`[data-testid="${id}"]`);

afterEach(() => {
  setWording("technical");
  vi.restoreAllMocks();
});

describe("Layer details from the layer row menu", () => {
  it("opens RMK, switches to Friendly and JSON, copies and closes with Escape", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const page = await mountWorkbench(<SidePanel />, { fixture: "tailorkey", mode: "draft" });
    await page.click(page.page.querySelector<HTMLElement>('button[aria-label="Layer actions for Cursor"]')!);
    await page.click(page.button("Show details"));

    expect(dialog(page, "layer-details")).not.toBeNull();
    await page.until(() => /\[\[layer\]\]/.test(dialog(page, "layer-details")?.textContent ?? ""), "layer TOML");
    expect(dialog(page, "layer-details")?.textContent).toContain('name = "Cursor"');

    await page.click(page.button("Friendly"));
    const friendly = page.page.querySelector('[data-testid="layer-details-friendly"]')?.textContent ?? "";
    expect(friendly).toContain("Cursor");
    expect(friendly).toContain("Layer 4");
    expect(friendly).toContain("Base");

    await page.click(page.button("JSON"));
    expect(page.page.querySelector('[data-testid="layer-details-json"]')?.textContent).toContain('"name": "Cursor"');

    await page.click(page.button(/^Copy $/));
    expect(write).toHaveBeenCalledWith(expect.stringContaining('"index": 4'));

    await page.key("Escape");
    expect(dialog(page, "layer-details")).toBeNull();
    await page.unmount();
  });
});

describe("Combo details from the combo row menu", () => {
  it("opens RMK with the [[combo]] entries, switches to Friendly and JSON, and closes", async () => {
    setWording("friendly");
    const page = await mountWorkbench(<ComboList />, { fixture: "tailorkey", mode: "draft" });
    const menuBtn = page.page.querySelector<HTMLElement>('button[aria-label^="Actions for combo"]')!;
    await page.click(menuBtn);
    await page.click(page.button("Show details"));

    expect(dialog(page, "combo-details")).not.toBeNull();
    const friendly = page.page.querySelector('[data-testid="combo-details-friendly"]')?.textContent ?? "";
    expect(friendly).toContain("Base");
    expect(friendly).toContain("Autoshift");
    expect(friendly).toContain("50 ms");

    await page.click(page.button("RMK"));
    await page.until(() => /\[\[combo\]\]/.test(dialog(page, "combo-details")?.textContent ?? ""), "combo TOML");

    await page.click(page.button("JSON"));
    expect(page.page.querySelector('[data-testid="combo-details-json"]')?.textContent).toContain('"timeoutMs": 50');

    await page.key("Escape");
    expect(dialog(page, "combo-details")).toBeNull();
    await page.unmount();
  });
});

describe("Behavior details from behavior row menus", () => {
  it("opens from the Behavior Library row menu with RMK, Friendly and JSON views", async () => {
    const page = await mountWorkbench(<BehaviorLibrary kinds={["macros", "morse", "forks", "profiles"]} />, {
      fixture: "tailorkey",
      mode: "draft",
    });

    // Macro row
    await page.click(page.page.querySelector<HTMLElement>('button[aria-label^="Actions for "]')!);
    await page.click(page.button("Show details"));
    expect(dialog(page, "behavior-details")).not.toBeNull();
    await page.until(() => /\[\[macro\]\]/.test(dialog(page, "behavior-details")?.textContent ?? ""), "macro TOML");

    await page.click(page.button("Friendly"));
    expect(page.page.querySelector('[data-testid="behavior-details-friendly"]')?.textContent).toContain("Macro");
    await page.click(page.button("JSON"));
    expect(page.page.querySelector('[data-testid="behavior-details-json"]')?.textContent).toContain('"kind": "macros"');
    await page.key("Escape");
    expect(dialog(page, "behavior-details")).toBeNull();

    // Switch to Profiles tab and open a named profile's details
    await page.click(page.button("Profiles"));
    await page.click(page.page.querySelector<HTMLElement>('button[aria-label="Actions for HRM_pinky_v1_TK"]')!);
    await page.click(page.button("Show details"));
    await page.until(
      () => /\[behavior\.morse\.profiles\.HRM_pinky_v1_TK\]/.test(dialog(page, "behavior-details")?.textContent ?? ""),
      "profile TOML",
    );
    await page.click(page.button("Friendly"));
    const friendly = page.page.querySelector('[data-testid="behavior-details-friendly"]')?.textContent ?? "";
    expect(friendly).toContain("HRM_pinky_v1_TK");
    expect(friendly).toContain("Used by");
    await page.unmount();
  });

  it("opens from All your behaviors row menu as well", async () => {
    setWording("friendly");
    const page = await mountWorkbench(<AllBehaviors />, { fixture: "tailorkey", mode: "draft" });
    await page.click(page.page.querySelector<HTMLElement>('button[aria-label="Actions for HRM_pinky_v1_TK"]')!);
    await page.click(page.button("Show details"));

    expect(dialog(page, "behavior-details")).not.toBeNull();
    const friendly = page.page.querySelector('[data-testid="behavior-details-friendly"]')?.textContent ?? "";
    expect(friendly).toContain("Tap timing");
    expect(friendly).toContain("HRM_pinky_v1_TK");

    const rmkTab = [...dialog(page, "behavior-details")!.querySelectorAll<HTMLButtonElement>("button")].find(
      (btn) => btn.textContent?.trim() === "RMK",
    )!;
    await page.click(rmkTab);
    await page.until(
      () => /\[behavior\.morse\.profiles\.HRM_pinky_v1_TK\]/.test(dialog(page, "behavior-details")?.textContent ?? ""),
      "profile TOML in AllBehaviors",
    );
    await page.unmount();
  });
});

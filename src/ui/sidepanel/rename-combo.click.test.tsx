// @vitest-environment happy-dom
// Rename in a combo's menu (ADR 0048): the name shows on the card, is found by
// the list's search, is one Undo step, survives Save and reopen, and travels on
// the Magic Clipboard. On TailorKey, which has combos.

import { describe, expect, it, vi } from "vitest";
import { labelsFromToml } from "../../config/behavior-labels";
import { exportDocument } from "../../config/transfer";
import { offlineGlove80Catalog } from "../../session/offline/glove80";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { VOICES, speak } from "../../test/voices";
import { magicClipboard } from "../clipboard/clipStore";
import { MessageHost } from "../messages/MessageHost";
import { ComboList } from "./ComboList";

const cards = (page: Mounted) => [...page.page.querySelectorAll<HTMLElement>('[data-testid="combo-row"]')];

async function openMenu(page: Mounted, card: HTMLElement) {
  await page.click(card.querySelector<HTMLElement>('button[aria-label^="Actions for combo"]')!);
}

async function rename(page: Mounted, card: HTMLElement, name: string) {
  await openMenu(page, card);
  await page.click(page.button(/^Rename $/));
  const input = page.page.querySelector<HTMLInputElement>('input[aria-label="Combo name"]')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setValue.call(input, name);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await page.run(() => input.form!.requestSubmit());
  await page.until(() => !page.page.querySelector('input[aria-label="Combo name"]'), "the rename to end");
}

describe("renaming a combo", () => {
  for (const voice of VOICES) {
    it(`shows the name on the card and finds it by search (${voice})`, async () => {
      speak(voice);
      const page = await mountWorkbench(<ComboList />, { fixture: "tailorkey", mode: "draft" });
      await rename(page, cards(page)[0], "Function keys");
      expect(cards(page)[0].textContent).toContain("Function keys");
      expect(cards(page)[0].querySelector('button[aria-label="Actions for combo Function keys"]')).not.toBeNull();
      const search = page.page.querySelector<HTMLInputElement>('input[aria-label="Search combos"]')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "function");
      await page.run(() => search.dispatchEvent(new Event("input", { bubbles: true })));
      expect(cards(page)).toHaveLength(1);
    });
  }

  it("is one Undo step, survives Save and reopen, and travels on the clipboard", async () => {
    const page = await mountWorkbench(<ComboList />, { fixture: "tailorkey", mode: "draft" });
    const steps = page.state().history.past.length;
    await rename(page, cards(page)[0], "Function keys");
    expect(page.state().history.past).toHaveLength(steps + 1);
    const slot = Number(Object.keys(page.state().labels.combos)[0]);
    expect(page.state().labels.combos[slot]).toEqual({ name: "Function keys", description: "" });

    const saved = exportDocument(page.state(), offlineGlove80Catalog(), "toml");
    expect(saved).toContain('name = "Function keys"');
    expect(labelsFromToml(saved).combos).toEqual({ [slot]: { name: "Function keys", description: "" } });

    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await openMenu(page, cards(page)[0]);
    await page.click(page.button(/^Copy combo $/));
    const held = magicClipboard.get();
    expect(held?.kind === "combos" && held.names).toEqual(["Function keys"]);

    await page.bench.io.travel("undo");
    expect(page.state().labels.combos).toEqual({});
    expect(cards(page)[0].textContent).not.toContain("Function keys");
  });

  it("deleting a combo forgets its name, and the toast's Undo gives it back", async () => {
    const page = await mountWorkbench(
      <>
        <ComboList />
        <MessageHost />
      </>,
      { fixture: "tailorkey", mode: "draft" },
    );
    await rename(page, cards(page)[0], "Function keys");
    const named = page.state().labels.combos;
    await openMenu(page, cards(page)[0]);
    await page.click(page.button(/^Delete $/));
    expect(page.state().labels.combos).toEqual({});
    expect(page.shows("Combo Function keys deleted")).toBe(true);
    await page.click(page.button(/^Undo/));
    await page.until(() => Object.keys(page.state().labels.combos).length > 0, "the name back");
    expect(page.state().labels.combos).toEqual(named);
  });
});

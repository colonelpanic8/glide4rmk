// @vitest-environment happy-dom
// Layout properties → Details → Key groups (ADR 0057): offered on a board the
// registry does not know, marking the keys selected on the keymap.

import { describe, expect, it } from "vitest";
import { plain36Board } from "../../session/mock/plain36";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench } from "../../test/mount";
import { KeyGroupsSection } from "./KeyGroupsSection";

describe("the Key groups section", () => {
  it("marks the keys selected on the plain 36's keymap as a group, and clears it", async () => {
    const page = await mountWorkbench(<KeyGroupsSection label="" />, { board: plain36Board, mode: "draft" });
    expect(page.shows("Key groups")).toBe(true);
    expect(page.button("Mark", 0).getAttribute("aria-disabled")).toBe("true");
    await page.run(() => page.bench.dispatch({ type: "select", selection: { type: "key", row: 2, col: 5, more: [{ row: 2, col: 6 }] } }));
    await page.click(page.button("Mark 2 keys", 2));
    expect(page.state().keyGroups).toEqual({ thumbs: [{ row: 2, col: 6 }, { row: 2, col: 5 }] });
    expect(page.shows("2 keys")).toBe(true);
    await page.click(page.button("Clear"));
    expect(page.state().keyGroups).toEqual({});
  });

  it("is not offered on a board whose profile has its groups", async () => {
    for (const board of [glove80Board]) {
      const page = await mountWorkbench(<KeyGroupsSection label="" />, { board, mode: "draft" });
      expect(page.shows("Key groups")).toBe(false);
    }
    const file = await mountWorkbench(<KeyGroupsSection label="" />, { fixture: "plain", board: { lighting: false, pointing: false }, mode: "draft" });
    expect(file.shows("Key groups")).toBe(false);
  });
});

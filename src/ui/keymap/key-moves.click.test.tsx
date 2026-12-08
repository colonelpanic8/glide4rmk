// @vitest-environment happy-dom
// Moving keys from the keyboard on the simulated Glove80: Space picks a key
// up and the canvas pill says what to do while it waits; a move that ends
// without moving anything says so in a toast, and the pill lets it go.

import { act } from "react";
import { describe, expect, it } from "vitest";
import { getMessages } from "../messages/store";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { glove80Board } from "../../session/mock/glove80";
import { KeymapCenter } from "./KeymapCenter";

const pill = (page: Mounted) => page.page.querySelector("[aria-live=polite]")?.textContent ?? "";
const toasts = () => getMessages().toasts.map((toast) => toast.text);
const actionAt = (page: Mounted, row: number, col: number) => {
  const cols = page.bench.bundle.caps.num_cols;
  return page.state().want.layers[page.state().uiLayer][row * cols + col];
};

async function open(): Promise<Mounted> {
  const page = await mountWorkbench(<KeymapCenter />, { board: glove80Board, mode: "draft" });
  await page.dispatch({ type: "uiLayer", layer: 0 });
  return page;
}

async function focus(page: Mounted, row: number, col: number) {
  const key = page.canvasKey(row, col);
  act(() => {
    key.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  });
  return key;
}

async function pickUp(page: Mounted, row: number, col: number) {
  const key = await focus(page, row, col);
  await page.key(" ", undefined, key);
  expect(pill(page)).toContain("Picked up");
  return key;
}

describe("moving keys from the keyboard", () => {
  it("says what to do while a key is picked up, and a toast says Escape moved nothing", async () => {
    const page = await open();
    const key = await pickUp(page, 3, 1);
    await page.key("Escape", undefined, key);
    expect(toasts()).toContain("Nothing moved: the move was cancelled");
    expect(pill(page)).not.toContain("Picked up");
    expect(pill(page)).not.toContain("Nothing moved");
  });

  it("cancels a move when the layer changes, in a toast that leaves the pill", async () => {
    const page = await open();
    await pickUp(page, 3, 1);
    await page.dispatch({ type: "uiLayer", layer: 1 });
    expect(toasts()).toContain("Nothing moved: the layer changed");
    expect(pill(page)).not.toContain("Nothing moved");
    expect(pill(page)).not.toContain("Picked up");
  });

  it("drops a key where it was in a toast, and swaps two keys with no message left in the pill", async () => {
    const page = await open();
    const key = await pickUp(page, 3, 1);
    await page.key(" ", undefined, key);
    expect(toasts()).toContain("Nothing moved: the key was dropped where it was");
    expect(pill(page)).not.toContain("Nothing moved");

    const [first, second] = [actionAt(page, 3, 1), actionAt(page, 3, 2)];
    expect(first).not.toEqual(second);
    await pickUp(page, 3, 1);
    const other = await focus(page, 3, 2);
    expect(pill(page)).toContain("Press Space to swap");
    await page.key(" ", undefined, other);
    await page.until(() => actionAt(page, 3, 1) === second, "the swap");
    expect(actionAt(page, 3, 2)).toEqual(first);
    expect(toasts().some((text) => text.startsWith("Swapped"))).toBe(true);
    expect(pill(page)).not.toContain("Picked up");
  });
});

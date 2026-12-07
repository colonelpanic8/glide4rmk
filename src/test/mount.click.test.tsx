// @vitest-environment happy-dom
// The click harness itself (mount.tsx, ADR 0030): a step that returns a promise
// is waited for inside act(), so its updates never spill into the next test.
// Before, `run` left an async act() open after an Undo in Draft on the
// simulated Glove80, and a screen mounted in the next test stopped redrawing.

import { describe, expect, it } from "vitest";
import { glove80Board } from "../session/mock/glove80";
import { KeymapCenter } from "../ui/keymap/KeymapCenter";
import { mountWorkbench, type Mounted } from "./mount";

const pads = (page: Mounted) => [...page.page.querySelectorAll("[data-add-on]")].map((pad) => pad.getAttribute("data-add-on"));

describe("the click harness", () => {
  it("waits for a step that returns a promise: Undo in Draft on the simulated Glove80", async () => {
    const page = await mountWorkbench(<KeymapCenter />, { board: glove80Board, mode: "draft" });
    await page.run(() => page.bench.io.setModules(["rh-cirque"]));
    await page.run(() => page.bench.io.travel("undo"));
    expect(pads(page)).toEqual([]);
    expect(page.state().modules).toEqual([]);
  });

  it("mounts a screen that redraws after that test", async () => {
    const page = await mountWorkbench(<KeymapCenter />, { board: glove80Board, mode: "draft" });
    await page.run(() => page.bench.io.setModules(["rh-cirque"]));
    expect(pads(page)).toEqual(["right-touchpad"]);
  });
});

// @vitest-environment happy-dom
// The Glove80's touchpad modules on the keymap (ADR 0028): drawn where GLIDE
// draws them once the layout fits them (Details → Add-ons), gone again with
// Undo; a board without add-on places draws none.

import { describe, expect, it } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { KeymapCenter } from "./KeymapCenter";

const pads = (page: Mounted) => [...page.page.querySelectorAll("[data-add-on]")].map((pad) => pad.getAttribute("data-add-on"));

describe("touchpad modules on the keymap", () => {
  it("are drawn on the simulated Glove80 once the layout fits them, where GLIDE draws them, and not clickable", async () => {
    const page = await mountWorkbench(<KeymapCenter />, { board: glove80Board, mode: "draft" });
    expect(pads(page)).toEqual([]);
    await page.run(() => page.bench.io.setModules(["rh-cirque"]));
    expect(pads(page)).toEqual(["right-touchpad"]);
    const pad = page.page.querySelector('[data-add-on="right-touchpad"]')!;
    expect(pad.getAttribute("role")).toBeNull();
    expect(pad.querySelector("circle")!.getAttribute("cx")).toBe("10.7");
  });

  it("follow the layout's modules on a Glove80 file without lighting or pointing, Undo included", async () => {
    const page = await mountWorkbench(<KeymapCenter />, { fixture: "plain", board: { lighting: false, pointing: false }, mode: "draft" });
    expect(pads(page)).toEqual([]);
    await page.run(() => page.bench.io.setModules(["rh-cirque"]));
    await page.run(() => page.bench.io.setModules(["cirque"]));
    expect(pads(page)).toEqual(["left-touchpad", "right-touchpad"]);
    await page.run(async () => void (await page.bench.io.travel("undo")));
    expect(pads(page)).toEqual(["right-touchpad"]);
  });

  it("are not drawn on a board without add-on places", async () => {
    const page = await mountWorkbench(<KeymapCenter />, { board: plain36Board, mode: "draft" });
    await page.run(() => page.bench.io.setModules(["cirque"]));
    expect(pads(page)).toEqual([]);
  });
});

// @vitest-environment happy-dom
// The condition rules panel, as the person uses it: add a rule, narrow it by
// each kind of condition, reorder, move rules between layers, remove, revert.
// What it edits is the rule table in the draft (io.setRules), checked here.

import { describe, expect, it } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench, type Mounted } from "../../test/mount";
import type { Rule } from "../../model/lighting/rules";
import { ConditionalRulesPanel } from "./ConditionalRulesPanel";

/** The labelled control whose label starts with `text` (a condition's box, a field's select). */
function control<T extends HTMLElement>(page: Mounted, text: string, selector: string): T {
  const label = [...page.page.querySelectorAll("label")].find((one) => one.textContent?.trim().startsWith(text));
  const found = label?.querySelector<T>(selector);
  if (!found) throw new Error(`no ${selector} labelled ${text}`);
  return found;
}

async function choose(page: Mounted, select: HTMLSelectElement, value: string) {
  await page.run(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

/** The select that offers `value` (a condition's own select, which sits beside its box). */
const offering = (page: Mounted, value: string) =>
  [...page.page.querySelectorAll("select")].find((select) => [...select.options].some((option) => option.value === value))!;

const toggle = (page: Mounted, text: string) => page.click(control(page, text, 'input[type="checkbox"]'));
const pick = (page: Mounted, text: string, value: string) => choose(page, control<HTMLSelectElement>(page, text, "select"), value);

describe("the condition rules panel", () => {
  it("adds a rule and narrows it by every kind of condition, in the draft", async () => {
    const page = await mountWorkbench(<ConditionalRulesPanel />, { board: glove80Board, mode: "draft" });
    const before = page.state().want.runtimeConditionalScenes.length;
    await page.click(page.button("Add rule"));
    const rules = () => page.state().want.runtimeConditionalScenes;
    const last = (): Rule => rules()[rules().length - 1];
    expect(rules()).toHaveLength(before + 1);
    expect(page.shows(`Rule ${before + 1}`)).toBe(true);

    await toggle(page, "Layer condition");
    expect(last().cell.conditions.layer).toEqual({ layer: 0, active: true });
    await page.click(page.button("inactive"));
    expect(last().cell.conditions.layer?.active).toBe(false);

    await toggle(page, "Output-mode condition");
    expect(last().cell.conditions.output_mode).toBe("AlwaysOn");
    await choose(page, offering(page, "PoweredOnly"), "PoweredOnly");
    expect(last().cell.conditions.output_mode).toBe("PoweredOnly");

    await toggle(page, "Battery condition");
    await pick(page, "Charge", "Charging");
    expect(last().cell.conditions.battery).toMatchObject({ node: 0, charge: "Charging" });

    await toggle(page, "Effects state");
    expect(last().effects).toEqual({ enabled: true });
    await toggle(page, "Other layers");
    expect(last().layers).toEqual({ active: 0, inactive: 0 });
    await choose(page, offering(page, "inactive"), "active");
    expect(last().layers?.active).toBe(1);
    await toggle(page, "Lock indicators");
    expect(last().indicators).toEqual({ num_lock: undefined, caps_lock: true, scroll_lock: undefined });
    await pick(page, "Caps lock", "any");
    expect(last().indicators).toBeUndefined();
    await toggle(page, "Maintenance state");
    expect(last().maintenance).toEqual({ unlocked: true });
    await choose(page, offering(page, "locked"), "locked");
    expect(last().maintenance).toEqual({ unlocked: false });
    await toggle(page, "Split transport");
    await pick(page, "Force", "Wired");
    expect(last().split_transport).toEqual({ link: undefined, force: "Wired" });
    await toggle(page, "Connection");
    expect(last().connection).toBeDefined();
    await pick(page, "Transport", "Usb");
    expect(last().connection?.transport).toBe("Usb");
    await pick(page, "Transport", "");
    expect(last().connection).toBeUndefined();
    expect(page.shows("not sent")).toBe(true);
  });

  it("moves, re-points, removes and reverts", async () => {
    const page = await mountWorkbench(<ConditionalRulesPanel />, { board: glove80Board, mode: "draft" });
    const start = page.state().want.runtimeConditionalScenes;
    await page.click(page.button("Add rule"));
    await toggle(page, "Layer condition");
    const rules = () => page.state().want.runtimeConditionalScenes;
    const added = rules()[rules().length - 1];
    await page.click(page.page.querySelectorAll('button[title="Move earlier — later rules win"]')[rules().length - 1]);
    expect(rules()[rules().length - 2]).toBe(added);
    const to = [...page.page.querySelectorAll("label")].find((one) => one.textContent?.trim().startsWith("To"))!.querySelector("select")!;
    await choose(page, to, "2");
    await page.click(page.button(/^Move \d+ rules? to/));
    expect(rules().filter((rule) => rule.cell.conditions.layer?.layer === 2).length).toBeGreaterThan(0);
    await page.click(page.page.querySelectorAll('button[title="Remove this rule"]')[0]);
    expect(rules()).toHaveLength(start.length);
    await page.click(page.button("Revert"));
    expect(rules()).toEqual(start);
    expect(page.shows("Revert")).toBe(false);
  });
});

// @vitest-environment happy-dom
// A profile's keys that can make it a hold are a card in its editor (GLIDE's
// hold-tap builder): a click toggles a key on the board, one click picks the
// other hand, and Apply sends them with the timing as one operation, one Undo
// step, through the draft in Draft and Send's path in Live. A firmware that
// keeps no such keys says so.

import { describe, expect, it } from "vitest";
import type { KeyAction, MorseProfileEntry } from "../../../model/action-types";
import { emptyMorseProfile } from "../../../model/slots";
import { glove80Board } from "../../../session/mock/glove80";
import type { BoardSpec } from "../../../session/mock/board";
import { mountWorkbench, type Mounted } from "../../../test/mount";
import { VOICES, speak } from "../../../test/voices";
import { ProfileEditor } from "./ProfileEditor";
import { holdTriggerPositionsOf } from "../../../model/wanted";

const fast: MorseProfileEntry = { index: 2, name: "Fast", profile: { ...emptyMorseProfile(), hold_timeout_ms: 180 } };
const board: BoardSpec = { ...glove80Board, seedMorseProfiles: [fast], seedHoldTriggerPositions: [] };

const open = (mode: "draft" | "live" = "draft", spec: BoardSpec = board): Promise<Mounted> =>
  mountWorkbench(<ProfileEditor focus={2} onClose={() => {}} />, { board: spec, mode });
const card = (page: Mounted, id: string) => page.page.querySelector<HTMLElement>(`[data-card-id="${id}"] > button:not([data-grip])`)!;
const summary = (page: Mounted) => page.page.querySelector('[data-testid="hold-keys-summary"]')?.textContent;
const sent = async (page: Mounted) => (await page.bench.session.behavior.holdTriggerPositions()).positions;

describe("a profile's keys that can make it a hold", () => {
  for (const voice of VOICES) {
    it(`are a card whose board toggles a key with a click (${voice})`, async () => {
      speak(voice);
      const page = await open();
      expect(card(page, "keys").textContent).toMatch(voice === "friendly" ? /Which keys can make it a holdNone selected: every key/ : /Hold-trigger keysNone listed: any key triggers a hold/);
      await page.click(card(page, "keys"));
      await page.click(page.canvasKey(3, 12));
      await page.click(page.canvasKey(3, 11));
      expect(summary(page)).toBe(voice === "friendly" ? "Only 2 keys" : "2 keys listed");
      await page.click(page.canvasKey(3, 11));
      expect(summary(page)).toBe(voice === "friendly" ? "Only 1 key" : "1 key listed");
    });
  }

  it("are applied with the timing as one Undo step, in the draft until Send", async () => {
    const page = await open("draft");
    await page.click(card(page, "keys"));
    await page.click(page.canvasKey(3, 12));
    const undo = page.state().history.past.length;
    await page.click(page.button(/^(Apply|Add) to /));
    await page.until(() => holdTriggerPositionsOf(page.state()).length === 1, "applied");
    expect(holdTriggerPositionsOf(page.state())).toEqual([{ profile: 2, row: 3, col: 12 }]);
    expect(page.state().history.past.length).toBe(undo + 1);
    expect(await sent(page)).toEqual([]);
  });

  it("reach the keyboard at once in Live, through Send's path", async () => {
    const page = await open("live");
    await page.click(card(page, "keys"));
    await page.click(page.canvasKey(3, 12));
    await page.click(page.button(/^(Apply|Add) to /));
    await page.until(() => holdTriggerPositionsOf(page.state()).length === 1, "applied");
    await page.wait(50);
    expect(await sent(page)).toEqual([{ profile: 2, row: 3, col: 12 }]);
  });

  it("pick the other hand's letters and thumbs in one click when the profile's keys are all on one hand", async () => {
    const home = { TapHold: [{ Key: { Hid: "A" } }, { Modifier: { left_shift: true } }, 2] } as unknown as KeyAction;
    const layers = structuredClone(glove80Board.defaultLayers);
    layers[0][3 * 14 + 1] = home;
    const page = await open("draft", { ...board, defaultLayers: layers });
    await page.click(card(page, "keys"));
    expect(page.page.querySelector('[data-testid="hold-keys-left"]')).toBeNull();
    await page.click(page.page.querySelector<HTMLElement>('[data-testid="hold-keys-right"]')!);
    expect(summary(page)).toMatch(/24 keys/);
    expect(page.page.querySelector('[data-testid="hold-keys-right"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("say so on a firmware that keeps none", async () => {
    const page = await open("draft", { ...board, holdTriggerPositionCapacity: undefined });
    expect(card(page, "keys").textContent).toMatch(/Not in this firmware|Not on this keyboard/);
    await page.click(card(page, "keys"));
    expect(page.page.querySelector('[data-testid="hold-keys"]')).toBeNull();
  });
});

// @vitest-environment happy-dom
// The Profiles section is the profiles' list, as every behavior kind's is
// (ADR 0020): a row opens the profile in the editor shell, and the board
// default's row opens its keys that make a hold (ADR 0051).

import { describe, expect, it } from "vitest";
import type { MorseProfileEntry } from "../../model/action-types";
import { emptyMorseProfile } from "../../model/slots";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { VOICES, speak } from "../../test/voices";
import { BehaviorEditorHost } from "./editor/BehaviorEditorHost";
import { KindList } from "./KindList";
import { holdTriggerPositionsOf } from "../../model/wanted";

const fast: MorseProfileEntry = { index: 1, name: "Fast", profile: { ...emptyMorseProfile(), hold_timeout_ms: 150 } };
const open = (): Promise<Mounted> =>
  mountWorkbench(
    <>
      <KindList kind="profiles" />
      <BehaviorEditorHost />
    </>,
    { board: { ...glove80Board, seedMorseProfiles: [fast] }, mode: "draft" },
  );
const dialog = (page: Mounted) => page.page.querySelector("[role=dialog]");

describe("the Profiles section", () => {
  for (const voice of VOICES) {
    it(`lists the board default first, then each profile, and opens a profile in its editor (${voice})`, async () => {
      speak(voice);
      const page = await open();
      const board = page.page.querySelector('[data-testid="profile-default"]');
      expect(board?.textContent).toContain(voice === "friendly" ? "Keyboard default" : "Default profile");
      expect(board?.textContent).toMatch(/2 keys/);
      await page.click(page.button("Fast"));
      expect(dialog(page)?.getAttribute("aria-label")).toMatch(/1$/);
      expect(page.page.querySelector('[data-card-id="keys"]')).not.toBeNull();
    });
  }

  it("opens the board default's keys alone, and Apply sets them as one operation", async () => {
    const page = await open();
    await page.click(page.page.querySelector<HTMLElement>('[data-testid="profile-default"]')!);
    expect(page.page.querySelector('[role=dialog] input[aria-label="Name"]')).toBeNull();
    expect(page.page.querySelector('[data-card-id="timing"]')).toBeNull();
    await page.click(page.page.querySelector<HTMLElement>('[role=dialog] [data-key="3,1"]')!);
    await page.click(page.button(/^(Apply|Add) to /));
    await page.until(() => holdTriggerPositionsOf(page.state()).length === 3, "applied");
    expect(holdTriggerPositionsOf(page.state())).toContainEqual({ profile: 255, row: 3, col: 1 });
  });
});

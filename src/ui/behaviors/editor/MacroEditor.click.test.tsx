// @vitest-environment happy-dom
// The macro editor's step picker takes the rest of the pane, as the tap
// pattern editor's does, not a capped box. On TailorKey's first macro.

import { describe, expect, it } from "vitest";
import { mountWorkbench } from "../../../test/mount";
import { VOICES, speak } from "../../../test/voices";
import { MacroEditor } from "./MacroEditor";

describe("the macro editor's picker", () => {
  for (const voice of VOICES) {
    it(`fills the pane for a step and for + Add (${voice})`, async () => {
      speak(voice);
      const page = await mountWorkbench(<MacroEditor focus={0} onClose={() => {}} />, { fixture: "tailorkey", mode: "draft" });
      await page.click(page.page.querySelector<HTMLElement>('[data-testid="macro-row-0"]')!);
      expect(page.page.querySelector("[data-tile]")).not.toBeNull();
      expect(page.page.innerHTML).not.toContain("max-h-80");
      await page.click(page.button(/\+ Add/));
      await page.click(page.page.querySelector<HTMLElement>('[data-testid="macro-tab-step"]')!);
      expect(page.page.querySelector("[data-tile]")).not.toBeNull();
      expect(page.page.innerHTML).not.toContain("max-h-80");
    });
  }
});

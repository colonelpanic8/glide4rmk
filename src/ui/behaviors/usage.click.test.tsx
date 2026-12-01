// @vitest-environment happy-dom
// How a behavior is used, as All your behaviors and the library's header show
// it, in both voices: a macro another macro runs, a tap pattern only a fork's
// trigger names, a profile a tap-hold uses (with the key it is on). Usage reads
// what you want, so it follows an edit in Draft before Send.

import { describe, expect, it } from "vitest";
import type { Fork, KeyAction, MacroOp, Morse, MorseProfileEntry } from "../../model/action-types";
import { emptyFork, emptyMorse, emptyMorseProfile } from "../../model/slots";
import { glove80Board } from "../../session/mock/glove80";
import { mountWorkbench, type Mounted } from "../../test/mount";
import { VOICES, speak } from "../../test/voices";
import { termFor, type Wording } from "../terms";
import { AllBehaviors } from "./AllBehaviors";
import { LibraryEntry } from "./BehaviorLibrary";

const hid = (code: string) => ({ Key: { Hid: code } }) as Morse["actions"][number][1];
const plain: MacroOp[] = [{ Tap: hid("A") as never }];
const runs = (slot: number): MacroOp => ({ Tap: { TriggerMacro: slot } as never });
const pattern: Morse = { ...emptyMorse(), actions: [[1, hid("C")]] };
const fork: Fork = { ...emptyFork(), trigger: { Morse: 0 } as KeyAction, negative_output: { Single: hid("D") } as KeyAction, positive_output: { Single: hid("E") } as KeyAction };
const timing: MorseProfileEntry = { index: 1, name: "Quick", profile: { ...emptyMorseProfile(), hold_timeout_ms: 150 } };

const open = (): Promise<Mounted> =>
  mountWorkbench(
    <>
      <LibraryEntry open={false} onToggle={() => {}} />
      <AllBehaviors />
    </>,
    {
      board: { ...glove80Board, seedMacros: [[runs(1)], plain, plain], seedMorse: [pattern], seedForks: [fork], seedMorseProfiles: [timing] },
      mode: "draft",
    },
  );

/** The usage badge of the row named `name`. */
function badge(page: Mounted, name: string): string {
  const box = page.page.querySelector(`input[aria-label="Select ${name}"]`);
  const row = box?.closest(".group");
  if (!row) throw new Error(`no row ${name}`);
  return row.querySelector("span.uppercase")?.textContent ?? "";
}

const said = (wording: Wording) => ({
  notUsed: termFor("usage.notUsed", wording),
  onlyUnused: termFor("usage.onlyUnused", wording),
  times: (count: number) => termFor("usage.times", wording, { count }),
  count: (count: number) => termFor("usage.countNotUsed", wording, { count }),
  morse: termFor("kind.morse", wording),
});

describe("how a behavior is used", () => {
  for (const voice of VOICES) {
    it(`counts every kind of use, and follows an edit in Draft before Send (${voice})`, async () => {
      speak(voice);
      const words = said(voice);
      const page = await open();
      expect(badge(page, "Macro 0")).toBe(words.notUsed);
      expect(badge(page, "Macro 1")).toBe(words.onlyUnused);
      expect(badge(page, `${words.morse} 0`)).toBe(words.notUsed);
      expect(badge(page, "Quick")).toBe(words.notUsed);
      expect(page.shows(words.count(5))).toBe(true);

      await page.bench.io.setKey(0, 1, 1, { Single: { TriggerMacro: 0 } } as KeyAction);
      await page.bench.io.setKey(0, 1, 2, { TapHold: [hid("F"), hid("LShift"), 1] } as KeyAction);
      await page.until(() => badge(page, "Macro 0") === words.times(1), "usage follows the draft");
      expect(badge(page, "Macro 1")).toBe(words.times(1));
      expect(badge(page, "Macro 2")).toBe(words.notUsed);
      expect(badge(page, "Quick")).toBe(words.times(1));
      expect(page.shows(words.count(2))).toBe(true);
      const cols = page.bench.bundle.caps.num_cols;
      expect(page.state().base.layers[0][cols + 1]).not.toEqual({ Single: { TriggerMacro: 0 } });

      await page.click(page.button("Quick"));
      expect(page.shows(termFor("usage.usedBy", voice))).toBe(true);
      expect(page.shows(/r1c2/)).toBe(true);
      await page.unmount();
    });
  }
});

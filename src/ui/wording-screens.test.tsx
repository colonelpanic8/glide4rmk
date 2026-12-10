// The screens that moved their words into ui/terms.ts, drawn in both voices:
// each shows the term in the voice it is in, and never the other voice's word
// where the two differ.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderInWorkbench } from "../test/workbench";
import { speak, VOICES } from "../test/voices";
import { AllBehaviors } from "./behaviors/AllBehaviors";
import { BehaviorLibrary } from "./behaviors/BehaviorLibrary";
import { BleCard } from "./device/BleCard";
import { CheckLayoutWindow } from "./check/CheckLayoutWindow";
import { ConnectionChip } from "./draft/ConnectionChip";
import { DetailsSection } from "./properties/DetailsSection";
import { SettingsBody } from "./SettingsPanel";
import { getSavedWording, getWording, setSessionWording, setWording, termFor, type TermId, type Wording } from "./terms";

const caps = { num_layers: 12, max_combos: 32, max_morses: 16, max_macros: 4, max_forks: 8, ble_enabled: true, num_ble_profiles: 4, is_split: true, num_split_peripherals: 1 };

/** The term's text in `voice` is there; the other voice's is not, where they differ. */
function speaks(html: string, voice: Wording, ...ids: TermId[]) {
  const other: Wording = voice === "technical" ? "friendly" : "technical";
  for (const id of ids) {
    expect(html, `${id} in ${voice}`).toContain(termFor(id, voice));
    if (termFor(id, other) !== termFor(id, voice) && !termFor(id, voice).includes(termFor(id, other))) {
      expect(html, `${id} not in ${other}`).not.toContain(`>${termFor(id, other)}<`);
    }
  }
}

describe.each(VOICES)("in the %s voice", (voice) => {
  it("Layout properties → Details names what the keyboard holds", () => {
    speak(voice);
    const html = renderInWorkbench(<DetailsSection />, { bundle: { caps, model: { name: "Glove80" } } }, { workspaceName: "x", migrationTarget: null });
    speaks(html, voice, "layout.keyboard", "section.combos", "section.morse", "section.forks", "ble.profiles");
  });

  it("the Behavior Library and All your behaviors name their kinds", () => {
    speak(voice);
    const library = renderInWorkbench(<BehaviorLibrary kinds={["morse", "forks"]} />);
    speaks(library, voice, "section.usage", "section.morse", "section.forks");
    const all = renderInWorkbench(<AllBehaviors />);
    expect(all).toContain('aria-label="Terminology"');
  });

  it("the connection chip names Draft and the keyboard", () => {
    speak(voice);
    speaks(renderInWorkbench(<ConnectionChip />, { bundle: { session: { kind: "mock" }, info: { product_name: "" } } }), voice, "send.draft", "area.device");
  });

  it("the Bluetooth card names its profiles", () => {
    speak(voice);
    const html = renderInWorkbench(<BleCard />, { bundle: { caps } });
    expect(html).toContain(termFor("ble.profiles", voice));
  });

  it("Check my layout speaks in the chosen voice", () => {
    speak(voice);
    const html = renderInWorkbench(
      <CheckLayoutWindow />,
      { bundle: { caps } },
      { workspaceName: "x", migrationTarget: null },
    );
    speaks(html, voice, "check.title", "check.allGood");
  });

  it("Settings keeps showing the saved default, whatever a pill chose", () => {
    speak(voice);
    const html = renderToStaticMarkup(<SettingsBody />);
    expect(getWording()).toBe(voice);
    expect(html).toMatch(new RegExp(`aria-pressed="true"[^>]*>${getSavedWording() === "friendly" ? "Friendly" : "RMK"}<|aria-checked="true"[^>]*>${getSavedWording() === "friendly" ? "Friendly" : "RMK"}<`));
  });
});

describe("the voice", () => {
  it("follows a pill for every screen, until a default is saved", () => {
    expect(getWording()).toBe("technical");
    setSessionWording("friendly");
    expect(getWording()).toBe("friendly");
    expect(getSavedWording()).toBe("technical");
    setWording("technical");
    expect(getWording()).toBe("technical");
  });

  it("goes back to the default when the workbench ends (the test setup ends one after each test)", () => {
    expect(getWording()).toBe("technical");
  });
});

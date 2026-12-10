// The screens that moved their words into ui/terms.ts, drawn in both voices:
// each shows the term in the voice it is in, and never the other voice's word
// where the two differ.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emptyCombo } from "../model/slots";
import { newRule } from "../model/lighting/rules";
import { glove80Board } from "../session/mock/glove80";
import { ortho60Board } from "../session/mock/ortho60";
import { renderInWorkbench, renderOnBoard } from "../test/workbench";
import { speak, VOICES } from "../test/voices";
import { CombosTab } from "./advanced/CombosTab";
import { TransformsTab } from "./advanced/TransformsTab";
import { AllBehaviors } from "./behaviors/AllBehaviors";
import { BehaviorLibrary } from "./behaviors/BehaviorLibrary";
import { BleCard } from "./device/BleCard";
import { DeviceMode } from "./device/DeviceMode";
import { ConnectionChip } from "./draft/ConnectionChip";
import { LayerLighting } from "./keymap/LayerLighting";
import { EffectTimingFields } from "./lighting/EffectEditor";
import { BackgroundPanel } from "./lighting/BackgroundPanel";
import { RuleEditor } from "./lighting/rules/RuleEditor";
import { DetailsSection } from "./properties/DetailsSection";
import { EffectsSection } from "./properties/EffectsSection";
import { LayerLightsSection } from "./properties/LayerLightsSection";
import { StatusLightsSection } from "./properties/StatusLightsSection";
import { SidePanel } from "./sidepanel/SidePanel";
import { ComboList } from "./sidepanel/ComboList";
import { SettingsBody } from "./SettingsPanel";
import { getSavedWording, getWording, setSessionWording, setWording, termFor, type TermId, type Wording } from "./terms";

const caps = { num_layers: 12, max_combos: 32, max_morses: 16, max_macros: 4, max_forks: 8, ble_enabled: true, num_ble_profiles: 4, is_split: true, num_split_peripherals: 1 };

/** Escape HTML entities as React's static markup does for apostrophes and ampersands. */
const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");

/** The term's text in `voice` is there; the other voice's is not, where they differ. */
function speaks(html: string, voice: Wording, ...ids: TermId[]) {
  const other: Wording = voice === "technical" ? "friendly" : "technical";
  for (const id of ids) {
    const mine = escapeHtml(termFor(id, voice));
    const theirs = escapeHtml(termFor(id, other));
    expect(html, `${id} in ${voice}`).toContain(mine);
    if (theirs !== mine && !mine.includes(theirs)) {
      expect(html, `${id} not in ${other}`).not.toContain(`>${theirs}<`);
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

  it("Settings keeps showing the saved default, whatever a pill chose", () => {
    speak(voice);
    const html = renderToStaticMarkup(<SettingsBody />);
    expect(getWording()).toBe(voice);
    expect(html).toMatch(new RegExp(`aria-pressed="true"[^>]*>${getSavedWording() === "friendly" ? "Friendly" : "RMK"}<|aria-checked="true"[^>]*>${getSavedWording() === "friendly" ? "Friendly" : "RMK"}<`));
  });

  it("the side panel and combo list speak in both voices", async () => {
    speak(voice);
    const panel = await renderOnBoard(glove80Board, <SidePanel />);
    speaks(panel, voice, "layers.heading", "section.combos");
    const combos = await renderOnBoard(glove80Board, <ComboList />);
    speaks(combos, voice, "combo.create", "combo.allLayers");
    const empty = renderInWorkbench(<ComboList />, { bundle: { caps } });
    speaks(empty, voice, "combo.create", "combo.empty");
  });

  it("Combos (Advanced) and Transforms speak in both voices", async () => {
    speak(voice);
    const combos = renderInWorkbench(<CombosTab nav={null} goBehavior={() => {}} />, { bundle: { caps }, state: { want: { combos: [emptyCombo()] } } });
    speaks(combos, voice, "section.combos", "combo.selectPrompt", "combo.add", "combo.empty");
    const transforms = await renderOnBoard(glove80Board, <TransformsTab nav={null} />);
    speaks(transforms, voice, "transform.osSwap.title", "transform.osSwap.desc", "transform.osSwap.run");
  });

  it("the Device screen's cards speak in both voices", async () => {
    speak(voice);
    const html = await renderOnBoard(glove80Board, <DeviceMode />);
    speaks(
      html,
      voice,
      "device.identity",
      "device.vidPid",
      "device.rmkFirmware",
      "device.rynkProtocol",
      "device.build",
      "device.battery",
      "device.connection",
      "device.transport",
      "ble.name",
      "device.matrixTester",
      "device.testMatrix",
      "device.diagnostics",
      "device.lightingReport",
      "device.dangerZone",
      "device.bootloaderAction",
      "device.wipeAction",
    );
  });

  it("the Key lighting tab and Custom timing fields speak in both voices", async () => {
    speak(voice);
    const tab = await renderOnBoard(glove80Board, <LayerLighting ledId={0} />);
    speaks(tab, voice, "keyLight.off", "keyLight.offDesc", "keyLight.color", "keyLight.colorDesc", "keyLight.below", "keyLight.belowDesc", "keyLight.status", "keyLight.statusDesc");
    const blink = renderToStaticMarkup(<EffectTimingFields kind="Blink" timing={{ periodMs: 600, duty: 50, stepMs: 40, phaseMs: 0 }} onTiming={() => {}} />);
    speaks(blink, voice, "lightTiming.period", "lightTiming.duty", "lightTiming.phase");
    const breathe = renderToStaticMarkup(<EffectTimingFields kind="Breathe" timing={{ periodMs: 600, duty: 50, stepMs: 40, phaseMs: 0 }} onTiming={() => {}} />);
    speaks(breathe, voice, "lightTiming.period", "lightTiming.step", "lightTiming.phase");
  });

  it("Layout properties' Layer lights, RGB Effects and Status lights speak in both voices", async () => {
    speak(voice);
    const layers = await renderOnBoard(glove80Board, <LayerLightsSection />);
    speaks(layers, voice, "rgb.policyTop", "rgb.policyStack", "rgb.wakeLayers", "rgb.clearEllipsis");
    const effects = await renderOnBoard(glove80Board, <EffectsSection />);
    speaks(effects, voice, "rgb.effect", "rgb.palette", "rgb.background");
    const bg = await renderOnBoard(ortho60Board, <BackgroundPanel />);
    speaks(bg, voice, "rgb.background", "rgb.bgValue");
    const status = await renderOnBoard(glove80Board, <StatusLightsSection />);
    speaks(status, voice, "rules.add", "lighting.statusSetups");
    const rule = {
      ...newRule(0, { Solid: { color: { r: 255, g: 0, b: 0 } } }),
      connection: { transport: "Ble" as const, profile: undefined, ble_state: undefined, bonded: undefined, usb_connected: undefined },
    };
    const editor = await renderOnBoard(
      glove80Board,
      <RuleEditor rule={rule} number={1} edit={() => {}} onClose={() => {}} leds={[0]} ledName={() => "K0"} numLayers={2} nameOf={(n) => `L${n}`} nodes={[0, 1]} />,
    );
    speaks(editor, voice, "rules.condLayer", "rules.condOutputMode", "rules.condBattery", "device.connection", "device.transport", "rules.bleState", "rules.bondedSlot", "rules.condEffects", "rules.condLocks", "rgb.effect");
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

// @vitest-environment happy-dom
// The screens changed on 1 December, in both voices (todo 42): the Device
// screen, the Bluetooth card, the key picker's tabs, the condition rules being
// edited, and the start screen's new layouts. Each shows the term in the voice
// it is in, and never the other voice's text where the two differ.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { KeyAction } from "../model/action-types";
import { emptyFork } from "../model/slots";
import { glove80Board } from "../session/mock/glove80";
import { mountWorkbench } from "../test/mount";
import { renderOnBoard } from "../test/workbench";
import { speak, VOICES } from "../test/voices";
import { NEW_LAYOUT_BOARDS } from "../config/document-board";
import { ConnectScreen } from "./ConnectScreen";
import { DeviceMode } from "./device/DeviceMode";
import { ReviewWindow } from "./draft/ReviewWindow";
import { ActionEditor } from "./keymap/ActionEditor";
import { KeymapCenter } from "./keymap/KeymapCenter";
import { ConditionalRulesPanel } from "./lighting/ConditionalRulesPanel";
import { termFor, type TermId, type TermValues, type Wording } from "./terms";

/** The term's text in `voice` is there; the other voice's is not, where they differ
 *  (in markup, as a whole element's text, since a short word can be part of another). */
function speaks(text: string, voice: Wording, ...terms: Array<TermId | [TermId, TermValues]>) {
  const other: Wording = voice === "technical" ? "friendly" : "technical";
  for (const one of terms) {
    const [id, values] = typeof one === "string" ? [one, undefined] : one;
    const mine = termFor(id, voice, values);
    const theirs = termFor(id, other, values);
    expect(text, `${id} in ${voice}`).toContain(mine);
    const whole = text.startsWith("<") ? `>${theirs}<` : theirs;
    if (theirs !== mine && !mine.includes(theirs)) expect(text, `${id} not in ${other}`).not.toContain(whole);
  }
}

describe.each(VOICES)("in the %s voice", (voice) => {
  it("the Device screen names what the keyboard can do", async () => {
    speak(voice);
    const html = await renderOnBoard(glove80Board, <DeviceMode />);
    speaks(html, voice, "device.capabilities", "device.matrix", "device.encoders", "device.leds", "device.lighting", "device.bulk", "device.centralHalf", ["device.split", { count: 1, halves: 2 }], ["device.bluetooth", { count: 4 }]);
  });

  it("the Bluetooth card and Follow the cable name what they do", async () => {
    speak(voice);
    const page = await mountWorkbench(<DeviceMode />, { board: glove80Board, mode: "live" });
    await page.until(() => page.shows(termFor("device.followCable", voice)), "the cable row");
    const text = page.page.textContent ?? "";
    speaks(text, voice, "device.followCable", "device.followCableHint", "ble.forgetAll", "ble.switch", "ble.forget", "ble.active", "device.preferred");
    await page.until(() => page.shows(termFor("ble.peripherals", voice)), "the peripherals");
    speaks(page.page.textContent ?? "", voice, "ble.peripherals", ["ble.peripheral", { n: 1 }]);
  });

  it("the key picker names its tabs", async () => {
    speak(voice);
    const html = await renderOnBoard(glove80Board, <ActionEditor current={"No" as KeyAction} numLayers={3} onCommit={() => {}} />);
    speaks(html, voice, "pick.behavior", "pick.system", "pick.lighting");
  });

  it("condition rules being edited say they wait for Send, and how to take them back", async () => {
    speak(voice);
    const page = await mountWorkbench(<ConditionalRulesPanel />, { board: glove80Board, mode: "draft" });
    const rules = page.state().want.runtimeConditionalScenes;
    expect(rules.length).toBeGreaterThan(0);
    await page.run(() => void page.bench.io.setRules(rules.slice(1)));
    speaks(page.page.textContent ?? "", voice, "rules.notSent", "lighting.revert");
  });

  it("the start screen offers a new layout for each board whose files open here", () => {
    speak(voice);
    const html = renderToStaticMarkup(
      <ConnectScreen providers={[]} attempt={null} notice={null} offlineBusy={false} onConnect={() => {}} onOpenFile={() => {}} onNewFile={() => {}} />,
    );
    const boards = NEW_LAYOUT_BOARDS.map((board) => board.name);
    speaks(html, voice, ...boards.map((board): [TermId, TermValues] => ["connect.newLayout", { board }]), ["connect.files", { boards: boards.join(" and ") }]);
  });

  it("Review & send and the key quick menu speak in both voices", async () => {
    speak(voice);
    const review = await mountWorkbench(<ReviewWindow onClose={() => {}} />, { board: glove80Board, mode: "draft" });
    const keyA: KeyAction = { Single: { Key: { Hid: "A" } } };
    const keyB: KeyAction = { Single: { Key: { Hid: "B" } } };
    await review.run(() => void review.bench.io.setKey(0, 0, 0, keyB));
    await review.run(() => void review.bench.io.setSlot("forks", 0, { ...emptyFork(), trigger: keyA, negative_output: keyA, positive_output: keyB }));
    await review.run(() => void review.bench.io.setBehavior({ ...review.state().want.behavior!, combo_timeout_ms: 42 }));
    await review.until(() => review.shows(termFor("review.settings", voice)), "review groups");
    const reviewText = document.body.textContent ?? "";
    speaks(reviewText, voice, ["review.keysOn", { layer: "Base" }], "section.forks", "review.forkOne", "review.settings", "review.atOnce");

    const map = await mountWorkbench(<KeymapCenter />, { board: glove80Board, mode: "draft" });
    const keyButton = map.canvasKey(0, 0);
    keyButton.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
    await map.until(() => (document.body.textContent ?? "").includes(termFor("keyMenu.details", voice)), "key quick menu");
    speaks(document.body.textContent ?? "", voice, "keyMenu.details", "keyMenu.transparent", "keyMenu.clear", "keyLight.color");
  });
});

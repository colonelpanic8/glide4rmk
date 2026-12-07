import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { initSync } from "../vendor/moergo-config-wasm/moergo_config_wasm";
import { initSync as initRynkSync } from "../vendor/rynk-wasm/rynk_wasm";
import { offlineGlove80Catalog } from "../session/offline/glove80";
import { openOfflineDocument } from "../session/offline/document";
import { fixtureText } from "../test/harness";
import { withFileBlinkDuties } from "./blink-duty";
import { parseDocument, renderDocument, type RuntimeSnapshot } from "./document";

beforeAll(() => {
  initSync({ module: readFileSync("src/vendor/moergo-config-wasm/moergo_config_wasm_bg.wasm") });
  initRynkSync({ module: readFileSync("src/vendor/rynk-wasm/rynk_wasm_bg.wasm") });
});

const catalog = offlineGlove80Catalog();
const blink = (led_id: number, duty: number) => ({
  layer: 0,
  led_id,
  effect: { Blink: { color: { r: 255, g: 0, b: 0 }, period_ms: 600, phase_ms: 0, duty } },
});

/** MoErgo's default Glove80 layout with a blink on LED 7 at `duty`, written as a file of an older GLIDE4RMK would. */
function oldFile(duty: number): string {
  const snapshot: RuntimeSnapshot = parseDocument(fixtureText("glove80-magic"), catalog).snapshot;
  snapshot.lighting!.scenes = [...snapshot.lighting!.scenes.filter(({ layer, led_id }) => layer !== 0 || led_id !== 7), blink(7, 50)];
  const text = renderDocument(snapshot, catalog, "toml");
  expect(text).toContain("duty = 50");
  return text.replace("duty = 50", `duty = ${duty}`);
}

describe("a blink's duty above 100 in a file", () => {
  it("is read as 100, the duty it already ran at, with a note for it", () => {
    const parsed = parseDocument(oldFile(128), catalog);
    expect(parsed.snapshot.lighting!.scenes).toContainEqual(blink(7, 100));
    expect(parsed.notes).toContainEqual({
      approximated: true,
      location: "layer 0, LED 7",
      message: expect.stringMatching(/^Lit throughout, as the keyboard already showed it: the blink's duty 128 is above 100/),
    });
  });

  it("leaves a file without one as it is, with no note", () => {
    const text = oldFile(100);
    expect(withFileBlinkDuties(text)).toEqual({ text, notes: [] });
    expect(parseDocument(text, catalog).notes).toEqual([]);
  });

  it("is read as 100 in a rule too, named by its number", () => {
    const text = `${oldFile(30)}
[[lighting.conditional_scene]]
led = 22
color = "#ff0000"
effect = "blink"
period_ms = 500
phase_ms = 0
duty = 255
`;
    const { text: clamped, notes } = withFileBlinkDuties(text);
    expect(clamped).not.toContain("duty = 255");
    const rules = (parseDocument(text, catalog).snapshot.lighting!.conditional_scenes ?? []);
    expect(rules.at(-1)?.effect).toMatchObject({ Blink: { duty: 100 } });
    expect(notes.map(({ location }) => location)).toEqual([`rule ${rules.length}, LED 22`]);
  });

  it("refuses, naming the blink and what to do, when the duty is not written as a plain number", () => {
    expect(() => withFileBlinkDuties(oldFile(50).replace("duty = 50", "duty = 0x80"))).toThrow(
      /blink at layer 0, LED 7 cannot be opened: its duty 128 is above 100[\s\S]*Set it to 100 in the file/,
    );
  });

  it("opens on the plain Glove80 without lighting", () => {
    const { session, parsed } = openOfflineDocument(oldFile(128), { lighting: false, pointing: false });
    expect(parsed?.notes.some(({ location }) => location === "layer 0, LED 7")).toBe(true);
    void session.close();
  });

  it("can be the file a save replaces", () => {
    const previous = oldFile(128);
    const snapshot = parseDocument(previous, catalog).snapshot;
    expect(() => renderDocument(snapshot, catalog, "toml", previous)).not.toThrow();
  });

  it("leaves MoErgo JSON alone", () => {
    const text = fixtureText("go60");
    expect(withFileBlinkDuties(text)).toEqual({ text, notes: [] });
  });
});

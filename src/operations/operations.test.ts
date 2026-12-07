import { describe, expect, it } from "vitest";
import type { BehaviorOptions, KeyAction, MorseProfile } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyboardImage } from "../sync/image";
import { noLabels } from "../model/behavior-labels";
import { emptyCombo } from "../model/slots";
import { catalog, FORMER_NAMES, guardInputOf, OPERATIONS, runOperation, type OperationFacts } from ".";
import { key, layout, mo, row } from "../test/image";

const behavior = {
  tri_layer: undefined,
  combo_prior_idle_ms: undefined,
  oneshot_activate_on_keypress: false,
  oneshot_quick_release: false,
  morse_enable_flow_tap: false,
  morse_prior_idle_ms: 0,
  morse_default_profile: {} as MorseProfile,
} as BehaviorOptions;

/** Two columns, three used layers of four. */
function image(): KeyboardImage {
  return layout()
    .layer("Base", row("MO(1) A"))
    .layer("Nav", row("B --"))
    .layer("Sym", row("C --"))
    .vacant()
    .with({ behaviorOptions: behavior, scenes: [{ layer: 1, led_id: 0, effect: { Solid: { color: { r: 1, g: 2, b: 3 } } } }] })
    .build();
}

const facts: OperationFacts = {
  board: null,
  bleProfiles: 4,
  cols: 2,
  sceneCapacity: 8,
  ruleCapacity: 4,
  activeLayers: [],
  compiledScenes: [],
  compiledRules: [],
  ledNodes: {},
  labels: noLabels(),
  macroSpace: null,
  holdTriggerCapacity: null,
};

const run = (name: Parameters<typeof runOperation>[0], input: unknown, on = image(), with_ = facts) =>
  runOperation(name, on, input as never, with_);

describe("the catalog", () => {
  it("lists every operation by name, with a description and its input fields, as plain data", () => {
    const listed = catalog();
    expect(listed.map((entry) => entry.name)).toEqual(Object.keys(OPERATIONS).filter((name) => !Object.hasOwn(FORMER_NAMES, name)));
    for (const entry of listed) {
      expect(OPERATIONS[entry.name].name, "an operation knows its own name").toBe(entry.name);
      expect(entry.description).toMatch(/\.$/);
      expect(entry.inputs.length).toBeGreaterThan(0);
      expect(JSON.parse(JSON.stringify(entry))).toEqual(entry);
    }
  });

  it("names operations as GLIDE does where GLIDE has them (ADR 0031)", () => {
    const names = catalog().map((entry) => entry.name);
    for (const glide of ["set_keys", "add_behavior", "update_behavior", "add_layer", "rename_layer"]) expect(names).toContain(glide);
    expect(names).not.toContain("create_behavior");
    expect(names).not.toContain("set_behavior");
  });

  it("still runs the former names, as the same operations", () => {
    for (const [former, now] of Object.entries(FORMER_NAMES)) expect(OPERATIONS[former as keyof typeof FORMER_NAMES]).toBe(OPERATIONS[now]);
  });

  it("checks the input before running, with a plain message", () => {
    expect(run("move_layer", { layer: 1 })).toEqual({ ok: false, message: "move_layer: to is missing" });
    expect(run("move_layer", { layer: -1, to: 2 })).toEqual({ ok: false, message: "move_layer: layer must be an integer from 0" });
    expect(run("apply_transform", { transform: "rot13" })).toMatchObject({ message: expect.stringMatching(/one of ctrl-gui-swap/) });
    expect(run("set_key_light", { layer: 0, leds: [1, "x"], light: { kind: "off" } })).toMatchObject({ message: expect.stringContaining("leds[1]") });
    expect(run("nothing" as never, {})).toEqual({ ok: false, message: "There is no operation called nothing" });
  });

  it("leaves the image it was given alone", () => {
    const before = image();
    const copy = structuredClone(before);
    run("swap_keys", { a: { layer: 0, row: 0, col: 0 }, b: { layer: 2, row: 0, col: 0 } }, before);
    run("move_layer", { layer: 1, to: 2 }, before);
    expect(before).toEqual(copy);
  });
});

describe("keys", () => {
  it("sets several keys at once, and refuses a key that does not exist", () => {
    const result = run("set_keys", { keys: [{ layer: 1, row: 0, col: 1, action: key("X") }, { layer: 2, row: 0, col: 0, action: "No" }] });
    expect(result).toMatchObject({ ok: true, image: { layers: [image().layers[0], [key("B"), key("X")], ["No", "No"], ["No", "No"]] } });
    expect(run("set_keys", { keys: [{ layer: 0, row: 0, col: 2, action: "No" }] })).toEqual({ ok: false, message: "There is no key at row 0, column 2" });
    expect(run("set_keys", { keys: [{ layer: 9, row: 0, col: 0, action: "No" }] })).toEqual({ ok: false, message: "Layer 9 does not exist" });
  });

  it("refuses a key whose place or action the keyboard cannot store, changing nothing", () => {
    const refused = { ok: false, message: "set_keys: keys[1] is not { layer, row, col, action } with an action the keyboard can store" };
    expect(run("set_keys", { keys: [{ layer: 0, row: 0, col: 0, action: "No" }, { layer: 0, row: 0, col: 1, action: { Single: { Key: { Hid: "Banana" } } } }] })).toEqual(refused);
    expect(run("set_keys", { keys: [{ layer: 0, row: 0, col: 0, action: "No" }, { layer: "0", row: 0, col: 1, action: "No" }] })).toEqual(refused);
  });

  it("swaps two keys, across layers too", () => {
    const result = run("swap_keys", { a: { layer: 0, row: 0, col: 1 }, b: { layer: 2, row: 0, col: 0 } });
    expect(result.ok && result.image.layers[0][1]).toEqual(key("C"));
    expect(result.ok && result.image.layers[2][0]).toEqual(key("A"));
  });
});

describe("layers", () => {
  it("moves a layer: the references follow, and the order says where each went", () => {
    const result = run("move_layer", { layer: 1, to: 2 });
    if (!result.ok) throw new Error(result.message);
    expect(result.image.metadata.slice(0, 3).map((slot) => slot.name)).toEqual(["Base", "Sym", "Nav"]);
    expect(result.image.layers[0][0]).toEqual(mo(2));
    expect(result.image.scenes).toEqual([{ ...image().scenes[0], layer: 2 }]);
    expect(result.layerOrder).toEqual([0, 2, 1]);
  });

  it("moves the layer a macro step turns on with it, and will not delete a layer a macro names", () => {
    const macros = { ...image(), scenes: [], macroOps: [[{ Tap: { LayerOn: 2 } }, { Delay: 10 }, { Release: { Key: { Hid: "A" } } }]] } as KeyboardImage;
    const moved = run("move_layer", { layer: 2, to: 1 }, macros);
    if (!moved.ok) throw new Error(moved.message);
    expect(moved.image.macroOps).toEqual([[{ Tap: { LayerOn: 1 } }, { Delay: 10 }, { Release: { Key: { Hid: "A" } } }]]);
    const onNav = { ...macros, layers: [row("B A"), ...macros.layers.slice(1)], macroOps: [[{ Press: { LayerOn: 1 } }]] } as KeyboardImage;
    expect(run("delete_layer", { layer: 1 }, onNav)).toEqual({ ok: false, message: "macro 0 step 0 refers to deleted layer 1" });
  });

  it("will not delete a layer something still lights or names, and will not move an active one", () => {
    expect(run("delete_layer", { layer: 1 })).toMatchObject({ ok: false });
    expect(run("move_layer", { layer: 1, to: 2 }, image(), { ...facts, activeLayers: [1] })).toMatchObject({
      ok: false,
      message: expect.stringMatching(/active layer/),
    });
  });

  it("needs layer names on the keyboard", () => {
    expect(run("move_layer", { layer: 1, to: 2 }, { ...image(), metadata: [] })).toEqual({
      ok: false,
      message: "this firmware does not support persistent layer metadata",
    });
  });
});

describe("lighting", () => {
  it("gives keys a colour on a layer, replacing their cells there", () => {
    const red = { r: 255, g: 0, b: 0 };
    const result = run("set_key_light", { layer: 1, leds: [0, 1], light: { kind: "color", color: red, effect: "Solid", timing: {} } });
    if (!result.ok) throw new Error(result.message);
    expect(result.image.scenes.map((cell) => [cell.layer, cell.led_id])).toEqual([[1, 0], [1, 1]]);
    expect(result.image.runtimeConditionalScenes).toEqual([]);
  });

  it("shows the layer below by removing the cells, and checks the keyboard has room", () => {
    const below = run("set_key_light", { layer: 1, leds: [0], light: { kind: "below" } });
    expect(below.ok && below.image.scenes).toEqual([]);
    const full = run("set_key_light", { layer: 0, leds: [0, 1], light: { kind: "off" } }, image(), { ...facts, sceneCapacity: 2 });
    expect(full).toEqual({ ok: false, message: "These lights don't fit: the layout would need 3 scene cells and the keyboard holds 2, all layers together. Used by Base (2) and Nav (1): clear a layer's lights, or light fewer keys, to free 1." });
  });

  it("puts a status light in the rules", () => {
    const result = run("set_key_light", { layer: 1, leds: [0], light: { kind: "usb" } });
    if (!result.ok) throw new Error(result.message);
    expect(result.image.scenes).toEqual([]);
    expect(result.image.runtimeConditionalScenes.length).toBeGreaterThan(0);
  });

  it("gives keys each their own effect, in place of their cells and status lights there", () => {
    const usb = run("set_key_light", { layer: 1, leds: [1], light: { kind: "usb" } });
    if (!usb.ok) throw new Error(usb.message);
    const red = { Solid: { color: { r: 255, g: 0, b: 0 } } };
    const blue = { Breathe: { color: { r: 0, g: 0, b: 255 }, period_ms: 1000, step_ms: 10 } };
    const result = run("set_key_effects", { layer: 1, cells: [{ led: 0, effect: red }, { led: 1, effect: blue }] }, usb.image);
    if (!result.ok) throw new Error(result.message);
    expect(result.image.scenes).toEqual([{ layer: 1, led_id: 0, effect: red }, { layer: 1, led_id: 1, effect: blue }]);
    expect(result.image.runtimeConditionalScenes).toEqual([]);
  });
});

describe("transforms", () => {
  it("swaps Ctrl and GUI everywhere", () => {
    const ctrl = { Single: { Key: { Hid: "LCtrl" } } } as KeyAction;
    const result = run("apply_transform", { transform: "ctrl-gui-swap" }, { ...image(), layers: [[ctrl, "No"], ["No", "No"], ["No", "No"], ["No", "No"]] });
    expect(result.ok && result.image.layers[0][0]).toEqual({ Single: { Key: { Hid: "LGui" } } });
  });
});

describe("combos", () => {
  it("sets several slots as one change, and refuses a slot or a value that is not a combo", () => {
    const combo = { Positions: { positions: [{ row: 0, col: 0 }, { row: 0, col: 1 }], output: key("Z"), layer: 1 } };
    const empty = emptyCombo();
    const two = { ...image(), combos: [empty, empty] };
    expect(run("set_combos", { combos: [{ slot: 0, combo }, { slot: 1, combo }] }, two)).toMatchObject({ ok: true, image: { combos: [combo, combo] } });
    expect(run("set_combos", { combos: [{ slot: 2, combo }] }, two)).toEqual({ ok: false, message: "There is no combo 2" });
    expect(run("set_combos", { combos: [{ slot: 0, combo: "No" }] }, two)).toEqual({ ok: false, message: "set_combos: combos[0] is not a combo" });
  });
});

describe("Guard's view of an image", () => {
  it("is the layout judgeChange takes", () => {
    const input = guardInputOf({ ...image(), morseProfiles: [null, { index: 1 } as never] }, 2);
    expect(input).toEqual({
      defaultLayer: 0,
      metadata: image().metadata,
      source: { layers: image().layers, cols: 2, combos: [], morse: [], forks: [], macroCount: 0, macroActions: [], encoders: image().encoders, profileSlots: [1], profileCount: 2 },
    });
  });
});

describe("rename_layer", () => {
  it("names a layer; nothing else changes", () => {
    const result = run("rename_layer", { layer: 1, name: " Navigation " });
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) return;
    expect(result.image.metadata[1]).toEqual({ occupied: true, name: "Navigation" });
    expect({ ...result.image, metadata: image().metadata }).toEqual(image());
  });

  it("keeps the image when the name is the one it has", () => {
    const before = image();
    expect(run("rename_layer", { layer: 1, name: "Nav" }, before)).toEqual({ ok: true, image: before });
  });

  it("refuses an empty, long or taken name, and a layer not in use", () => {
    expect(run("rename_layer", { layer: 1, name: "  " })).toEqual({ ok: false, message: "a layer needs a name" });
    expect(run("rename_layer", { layer: 1, name: "x".repeat(33) })).toEqual({ ok: false, message: "a layer's name has at most 32 UTF-8 bytes" });
    expect(run("rename_layer", { layer: 1, name: "Sym" })).toEqual({ ok: false, message: "there is a layer called Sym already" });
    expect(run("rename_layer", { layer: 3, name: "New" })).toEqual({ ok: false, message: "layer 3 is not in use" });
  });
});

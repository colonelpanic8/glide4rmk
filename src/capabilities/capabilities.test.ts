import { describe, expect, it } from "vitest";
import { bleProfilesOf, firmwareFactsOf, resolveCapabilities, type FactSource } from "./resolve";

const none: FactSource = {
  sceneStatus: null,
  runtimeConditionalStatus: null,
  lightingCaps: null,
  compiledSceneStatus: null,
  lightingExtension: null,
  pointingConfig: null,
  lightingState: null,
  lightingOutputMode: null,
  overlayReadSupported: false,
  programCapacity: null,
  caps: { max_morses: 0, max_patterns_per_key: 0, max_macros: 0, macro_space_size: 0, macros_writable: false, max_forks: 0, ble_enabled: false, num_ble_profiles: 0, max_combos: 0, max_combo_keys: 0, is_split: false, num_split_peripherals: 0, storage_enabled: false, bulk_transfer_supported: false },
  morseProfileCapacity: 0,
  morseHoldTriggerPositionCapacity: null,
};

describe("firmwareFactsOf", () => {
  it("reads a null connect-time read as a missing surface", () => {
    expect(firmwareFactsOf(none)).toEqual({
      sceneSlots: null,
      sceneStyles: null,
      ruleSlots: null,
      ruleConnections: false,
      ruleIndicators: false,
      ruleDevice: false,
      lighting: false,
      compiledScenes: false,
      extensionEffects: false,
      pointing: false,
      outputMode: false,
      overlay: false,
      programBytes: null,
      morseSlots: 0,
      morsePatterns: 0,
      macroSlots: 0,
      macroBytes: 0,
      macrosWritable: false,
      forkSlots: 0,
      profileSlots: 0,
      holdTriggerSlots: null,
      bleProfiles: null,
      comboSlots: 0,
      comboKeys: 0,
      splitPeripherals: null,
      storage: false,
      bulkTransfer: false,
    });
  });

  it("carries capacities through, including an empty table", () => {
    const facts = firmwareFactsOf({
      ...none,
      sceneStatus: { capacity: 0 },
      sceneStyleStatus: { capacity: 64 },
      runtimeConditionalStatus: { capacity: 24 },
    });
    expect(facts.sceneSlots).toBe(0);
    expect(facts.sceneStyles).toBe(64);
    expect(facts.ruleSlots).toBe(24);
    // Without scenes, a style status is ignored.
    expect(firmwareFactsOf({ ...none, sceneStyleStatus: { capacity: 64 } }).sceneStyles).toBeNull();
  });

  it("reads the lighting subsystem from the lighting state alone", () => {
    expect(firmwareFactsOf({ ...none, lightingState: {} }).lighting).toBe(true);
    expect(firmwareFactsOf(none).lighting).toBe(false);
  });

  it("needs both the state and the output mode for the output capability", () => {
    expect(firmwareFactsOf({ ...none, lightingState: {} }).outputMode).toBe(false);
    expect(firmwareFactsOf({ ...none, lightingOutputMode: {} }).outputMode).toBe(false);
    expect(firmwareFactsOf({ ...none, lightingState: {}, lightingOutputMode: {} }).outputMode).toBe(true);
  });

  it("offers the overlay only when the lighting subsystem answered its read", () => {
    expect(firmwareFactsOf({ ...none, lightingState: {}, overlayReadSupported: true }).overlay).toBe(true);
    expect(firmwareFactsOf({ ...none, lightingState: {} }).overlay).toBe(false);
    expect(firmwareFactsOf({ ...none, overlayReadSupported: true }).overlay).toBe(false);
  });

  it("offers effect programs only with the extension effects that run them", () => {
    expect(firmwareFactsOf({ ...none, lightingExtension: {}, programCapacity: 1024 }).programBytes).toBe(1024);
    expect(firmwareFactsOf({ ...none, programCapacity: 1024 }).programBytes).toBeNull();
  });
});

describe("resolveCapabilities", () => {
  it("offers combos, a split, storage and bulk transfer only when the firmware has them", () => {
    const caps = { ...none.caps, max_combos: 16, max_combo_keys: 4, is_split: true, num_split_peripherals: 1, storage_enabled: true, bulk_transfer_supported: true };
    const set = resolveCapabilities(firmwareFactsOf({ ...none, caps }));
    expect(set.get("combos")).toEqual({ id: "combos", slots: 16, perSlot: 4, reach: "device", readOnly: false });
    expect(set.get("split")).toEqual({ id: "split", slots: 1, reach: "build", readOnly: true });
    expect(set.has("storage")).toBe(true);
    expect(set.has("transfer.bulk")).toBe(true);
    // A board that is not split has no split, whatever its peripheral count says.
    expect(resolveCapabilities(firmwareFactsOf({ ...none, caps: { ...caps, is_split: false } })).has("split")).toBe(false);
  });

  it("offers nothing for a board with none of the optional surfaces", () => {
    const set = resolveCapabilities(firmwareFactsOf(none));
    expect(set.list()).toEqual([]);
    expect(set.get("lighting.scenes")).toBeUndefined();
    expect(set.has("pointing")).toBe(false);
  });

  it("describes each surface with its slots, reach and write access", () => {
    const set = resolveCapabilities({
      sceneSlots: 16,
      sceneStyles: 64,
      ruleSlots: 24,
      ruleConnections: false,
      ruleIndicators: false,
      ruleDevice: false,
      lighting: true,
      compiledScenes: true,
      extensionEffects: true,
      pointing: true,
      outputMode: true,
      overlay: true,
      programBytes: 1024,
      morseSlots: 32,
      morsePatterns: 8,
      macroSlots: 0,
      macroBytes: 0,
      macrosWritable: false,
      forkSlots: 0,
      profileSlots: 0,
      holdTriggerSlots: null,
      bleProfiles: null,
      comboSlots: 0,
      comboKeys: 0,
      splitPeripherals: null,
      storage: false,
      bulkTransfer: false,
    });
    expect(set.get("lighting.scenes")).toEqual({ id: "lighting.scenes", slots: 16, styles: 64, reach: "device", readOnly: false });
    expect(set.get("lighting.rules")).toEqual({ id: "lighting.rules", slots: 24, reach: "device", readOnly: false });
    expect(set.get("lighting.compiled")).toEqual({ id: "lighting.compiled", reach: "build", readOnly: true });
    expect(set.get("lighting.state")).toEqual({ id: "lighting.state", reach: "device", readOnly: false });
    expect(set.has("lighting.extension")).toBe(true);
    expect(set.has("lighting.output")).toBe(true);
    expect(set.get("lighting.overlay")).toEqual({ id: "lighting.overlay", reach: "device", readOnly: false });
    expect(set.get("lighting.program")).toEqual({ id: "lighting.program", bytes: 1024, reach: "device", readOnly: false });
    expect(set.has("pointing")).toBe(true);
    expect(set.get("keys.doubleTap")).toEqual({ id: "keys.doubleTap", slots: 32, reach: "device", readOnly: false });
    expect(set.get("behaviors.morse")).toEqual({ id: "behaviors.morse", slots: 32, perSlot: 8, reach: "device", readOnly: false });
    expect(set.list()).toHaveLength(11);
  });

  it("offers what the rules can test from the firmware's feature bits, only with a rule table", () => {
    const RULES = 1 << 17;
    const EFFECTS = 1 << 15;
    const INDICATORS = 1 << 16;
    const table = { ...none, runtimeConditionalStatus: { capacity: 32 } };
    const offered = (source: FactSource) =>
      resolveCapabilities(firmwareFactsOf(source))
        .list()
        .map((capability) => capability.id)
        .filter((id) => id.startsWith("lighting.rules."));
    // The tagged rule table carries every predicate.
    expect(offered({ ...table, lightingCaps: { features: RULES } })).toEqual([
      "lighting.rules.connection",
      "lighting.rules.indicators",
      "lighting.rules.device",
    ]);
    // The older encodings each carry their own, and never the device's state.
    expect(offered({ ...table, lightingCaps: { features: EFFECTS } })).toEqual(["lighting.rules.connection"]);
    expect(offered({ ...table, lightingCaps: { features: INDICATORS } })).toEqual(["lighting.rules.indicators"]);
    expect(offered({ ...table, lightingCaps: { features: 0 } })).toEqual([]);
    // No rule table: nothing to test with.
    expect(offered({ ...none, lightingCaps: { features: RULES } })).toEqual([]);
  });

  it("offers Bluetooth with the host profiles the firmware keeps, none without it", () => {
    const ble = (enabled: boolean, profiles: number) => resolveCapabilities(firmwareFactsOf({ ...none, caps: { ...none.caps, ble_enabled: enabled, num_ble_profiles: profiles } }));
    expect(ble(true, 3).get("bluetooth")).toEqual({ id: "bluetooth", slots: 3, reach: "device", readOnly: false });
    expect(bleProfilesOf(ble(true, 4))).toBe(4);
    expect(ble(false, 4).has("bluetooth")).toBe(false);
    expect(bleProfilesOf(ble(false, 4))).toBe(0);
  });

  it("offers a double tap only when a morse entry fits tap, hold and tap-tap", () => {
    const facts = firmwareFactsOf({ ...none, caps: { ...none.caps, max_morses: 8, max_patterns_per_key: 3 } });
    expect(resolveCapabilities(facts).get("keys.doubleTap")?.slots).toBe(8);
    expect(resolveCapabilities({ ...facts, morsePatterns: 2 }).has("keys.doubleTap")).toBe(false);
    expect(resolveCapabilities({ ...facts, morseSlots: 0 }).has("keys.doubleTap")).toBe(false);
  });

  it("offers each behavior kind the keyboard has slots for, macros with their shared bytes", () => {
    const facts = firmwareFactsOf({
      ...none,
      caps: { ...none.caps, max_macros: 32, macro_space_size: 1024, macros_writable: true, max_forks: 4 },
      morseProfileCapacity: 8,
    });
    const set = resolveCapabilities(facts);
    expect(set.get("behaviors.macros")).toEqual({ id: "behaviors.macros", slots: 32, bytes: 1024, reach: "device", readOnly: false });
    expect(set.get("behaviors.forks")?.slots).toBe(4);
    expect(set.get("behaviors.profiles")?.slots).toBe(8);
    expect(set.has("behaviors.morse")).toBe(false);
    expect(set.has("behaviors.profiles.holdTriggers")).toBe(false);
    const readOnly = firmwareFactsOf({ ...none, caps: { ...none.caps, max_macros: 4, macro_space_size: 64 } });
    expect(resolveCapabilities(readOnly).get("behaviors.macros")?.readOnly).toBe(true);
    expect(resolveCapabilities(firmwareFactsOf({ ...none, caps: { ...none.caps, max_macros: 4 } })).has("behaviors.macros")).toBe(false);
  });

  it("offers hold-trigger keys only when the firmware keeps a table of them", () => {
    const keys = (capacity: number | null) => resolveCapabilities(firmwareFactsOf({ ...none, morseProfileCapacity: 8, morseHoldTriggerPositionCapacity: capacity }));
    expect(keys(32).get("behaviors.profiles.holdTriggers")).toEqual({ id: "behaviors.profiles.holdTriggers", slots: 32, reach: "device", readOnly: false });
    expect(keys(null).has("behaviors.profiles.holdTriggers")).toBe(false);
    expect(keys(0).has("behaviors.profiles.holdTriggers")).toBe(false);
  });

  it("gives table capabilities a slot count the type can rely on", () => {
    const set = resolveCapabilities({ ...firmwareFactsOf(none), sceneSlots: 4, ruleSlots: 8 });
    const scenes = set.get("lighting.scenes");
    const rules = set.get("lighting.rules");
    // `slots` is a plain number here, not `number | undefined`.
    expect((scenes?.slots ?? 0) + (rules?.slots ?? 0)).toBe(12);
  });

  it("treats a supported but empty table as present with zero slots", () => {
    const set = resolveCapabilities({ ...firmwareFactsOf(none), sceneSlots: 0 });
    expect(set.has("lighting.scenes")).toBe(true);
    expect(set.get("lighting.scenes")?.slots).toBe(0);
  });
});

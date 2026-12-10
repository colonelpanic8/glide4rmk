// From what connecting found out about the firmware to the capabilities it
// offers. Pure and free of protocol types: the inputs are plain facts, so this
// layer needs nothing from the wire package, the session or the screen.

import type { Capability, CapabilityId, CapabilitySet } from "./types";
import { hasConnectionEffectsConditions, hasLayerIndicatorConditions, hasLightingFeature, RULES } from "./lighting-features";

/** The firmware facts the capabilities derive from, reduced to primitives so a
 *  hook can memoize on them without chasing object identity. */
export interface FirmwareFacts {
  /** Capacity of the on-device layer scene table; null when the firmware has none. */
  sceneSlots: number | null;
  /** Capacity of the scene table's distinct-effect style pool; null when unreported or scenes are absent. */
  sceneStyles: number | null;
  /** Capacity of the runtime lighting rule table; null when the firmware has none. */
  ruleSlots: number | null;
  /** What the rules can test besides a layer and a battery (`lighting-features.ts`). */
  ruleConnections: boolean;
  ruleIndicators: boolean;
  ruleDevice: boolean;
  /** The firmware has the lighting subsystem at all. */
  lighting: boolean;
  /** Layer scenes compiled into this firmware build. */
  compiledScenes: boolean;
  extensionEffects: boolean;
  pointing: boolean;
  /** The three-state lighting output policy and its live state. */
  outputMode: boolean;
  /** Lights that are shown and never stored: the overlay. */
  overlay: boolean;
  /** Largest effect program the extension's Custom effect runs; null when the firmware runs none. */
  programBytes: number | null;
  /** Entries in the morse (tap-dance) table; 0 when the firmware has none. */
  morseSlots: number;
  /** Patterns one morse entry can hold. */
  morsePatterns: number;
  /** Macro slots and the bytes they share; 0 when the firmware has none. */
  macroSlots: number;
  macroBytes: number;
  /** Whether macros can be changed (a firmware without storage serves its own). */
  macrosWritable: boolean;
  forkSlots: number;
  /** Tap-hold profile slots. */
  profileSlots: number;
  /** Hold-trigger keys all profiles share; null when the firmware keeps none. */
  holdTriggerSlots: number | null;
  /** Bluetooth host profiles; null without Bluetooth. */
  bleProfiles: number | null;
  /** Combo slots and the keys one combo holds; 0 when the firmware has none. */
  comboSlots: number;
  comboKeys: number;
  /** Peripheral halves beside the central one; null when the board is not split. */
  splitPeripherals: number | null;
  /** Changes are stored in flash. */
  storage: boolean;
  /** Many keys go in one transfer. */
  bulkTransfer: boolean;
}

/** Anything that carries the connect-time reads: a connect bundle or the
 *  workbench state. Structural on purpose, so neither has to be imported. */
export interface FactSource {
  sceneStatus: { capacity: number } | null;
  sceneStyleStatus?: { capacity: number } | null;
  runtimeConditionalStatus: { capacity: number } | null;
  /** The firmware's lighting feature bits; null when it has no lighting. */
  lightingCaps: { features: number } | null;
  compiledSceneStatus: unknown;
  lightingExtension: unknown;
  pointingConfig: unknown;
  lightingState: unknown;
  lightingOutputMode: unknown;
  /** Whether the firmware answered the overlay read. */
  overlayReadSupported: boolean;
  /** Largest effect program the firmware takes; null when it runs none. */
  programCapacity: number | null;
  caps: {
    max_morses: number;
    max_patterns_per_key: number;
    max_macros: number;
    macro_space_size: number;
    macros_writable: boolean;
    max_forks: number;
    ble_enabled: boolean;
    num_ble_profiles: number;
    max_combos: number;
    max_combo_keys: number;
    is_split: boolean;
    num_split_peripherals: number;
    storage_enabled: boolean;
    bulk_transfer_supported: boolean;
  };
  morseProfileCapacity: number;
  /** Hold-trigger keys all profiles share; null when the firmware has no such table. */
  morseHoldTriggerPositionCapacity: number | null;
}

/** A read that came back `null` means the firmware does not have the surface. */
export function firmwareFactsOf(source: FactSource): FirmwareFacts {
  return {
    sceneSlots: source.sceneStatus?.capacity ?? null,
    sceneStyles: source.sceneStatus !== null ? (source.sceneStyleStatus?.capacity ?? null) : null,
    ruleSlots: source.runtimeConditionalStatus?.capacity ?? null,
    ruleConnections: hasConnectionEffectsConditions(source.lightingCaps),
    ruleIndicators: hasLayerIndicatorConditions(source.lightingCaps),
    ruleDevice: hasLightingFeature(source.lightingCaps, RULES),
    lighting: source.lightingState !== null,
    compiledScenes: source.compiledSceneStatus !== null,
    extensionEffects: source.lightingExtension !== null,
    pointing: source.pointingConfig !== null,
    outputMode: source.lightingState !== null && source.lightingOutputMode !== null,
    overlay: source.lightingState !== null && source.overlayReadSupported,
    programBytes: source.lightingExtension !== null ? (source.programCapacity ?? null) : null,
    morseSlots: source.caps.max_morses,
    morsePatterns: source.caps.max_patterns_per_key,
    macroSlots: source.caps.macro_space_size > 0 ? source.caps.max_macros : 0,
    macroBytes: source.caps.macro_space_size,
    macrosWritable: source.caps.macros_writable,
    forkSlots: source.caps.max_forks,
    profileSlots: source.morseProfileCapacity,
    holdTriggerSlots: source.morseHoldTriggerPositionCapacity,
    bleProfiles: source.caps.ble_enabled ? source.caps.num_ble_profiles : null,
    comboSlots: source.caps.max_combos,
    comboKeys: source.caps.max_combo_keys,
    splitPeripherals: source.caps.is_split ? source.caps.num_split_peripherals : null,
    storage: source.caps.storage_enabled,
    bulkTransfer: source.caps.bulk_transfer_supported,
  };
}

export function resolveCapabilities(facts: FirmwareFacts): CapabilitySet {
  const found = new Map<CapabilityId, Capability>();
  const add = (capability: Capability) => found.set(capability.id, capability);

  if (facts.lighting) {
    add({ id: "lighting.state", reach: "device", readOnly: false });
  }
  if (facts.sceneSlots !== null) {
    add({
      id: "lighting.scenes",
      slots: facts.sceneSlots,
      ...(facts.sceneStyles !== null ? { styles: facts.sceneStyles } : {}),
      reach: "device",
      readOnly: false,
    });
  }
  if (facts.ruleSlots !== null) {
    add({ id: "lighting.rules", slots: facts.ruleSlots, reach: "device", readOnly: false });
    if (facts.ruleConnections) add({ id: "lighting.rules.connection", reach: "device", readOnly: false });
    if (facts.ruleIndicators) add({ id: "lighting.rules.indicators", reach: "device", readOnly: false });
    if (facts.ruleDevice) add({ id: "lighting.rules.device", reach: "device", readOnly: false });
  }
  if (facts.compiledScenes) {
    add({ id: "lighting.compiled", reach: "build", readOnly: true });
  }
  if (facts.extensionEffects) {
    add({ id: "lighting.extension", reach: "device", readOnly: false });
  }
  if (facts.outputMode) {
    add({ id: "lighting.output", reach: "device", readOnly: false });
  }
  if (facts.overlay) {
    add({ id: "lighting.overlay", reach: "device", readOnly: false });
  }
  if (facts.programBytes !== null) {
    add({ id: "lighting.program", bytes: facts.programBytes, reach: "device", readOnly: false });
  }
  // A double tap is a morse entry of tap, hold and tap-tap: three patterns.
  if (facts.morseSlots > 0 && facts.morsePatterns >= 3) {
    add({ id: "keys.doubleTap", slots: facts.morseSlots, reach: "device", readOnly: false });
  }
  if (facts.macroSlots > 0) {
    add({ id: "behaviors.macros", slots: facts.macroSlots, bytes: facts.macroBytes, reach: "device", readOnly: !facts.macrosWritable });
  }
  if (facts.morseSlots > 0) add({ id: "behaviors.morse", slots: facts.morseSlots, perSlot: facts.morsePatterns, reach: "device", readOnly: false });
  if (facts.forkSlots > 0) add({ id: "behaviors.forks", slots: facts.forkSlots, reach: "device", readOnly: false });
  if (facts.profileSlots > 0) add({ id: "behaviors.profiles", slots: facts.profileSlots, reach: "device", readOnly: false });
  if (facts.holdTriggerSlots !== null && facts.holdTriggerSlots > 0) add({ id: "behaviors.profiles.holdTriggers", slots: facts.holdTriggerSlots, reach: "device", readOnly: false });
  if (facts.bleProfiles !== null) add({ id: "bluetooth", slots: facts.bleProfiles, reach: "device", readOnly: false });
  if (facts.pointing) {
    add({ id: "pointing", reach: "device", readOnly: false });
  }
  if (facts.comboSlots > 0) add({ id: "combos", slots: facts.comboSlots, perSlot: facts.comboKeys, reach: "device", readOnly: false });
  if (facts.splitPeripherals !== null) add({ id: "split", slots: facts.splitPeripherals, reach: "build", readOnly: true });
  if (facts.storage) add({ id: "storage", reach: "device", readOnly: true });
  if (facts.bulkTransfer) add({ id: "transfer.bulk", reach: "device", readOnly: true });

  return {
    // Table capabilities are only ever stored with their slot count (above).
    get: ((id: CapabilityId) => found.get(id)) as CapabilitySet["get"],
    has: (id) => found.has(id),
    list: () => [...found.values()],
  };
}

/** How many Bluetooth host profiles the keyboard keeps; 0 without Bluetooth. */
export const bleProfilesOf = (capabilities: Pick<CapabilitySet, "get">): number => capabilities.get("bluetooth")?.slots ?? 0;

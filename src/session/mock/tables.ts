// The simulated board's tables and settings: the combo, morse and fork
// slots, the macro region, behavior timing and options, tap-hold profiles and
// their hold-trigger keys, auto-mouse layers and pointing. Every read and write
// clones, so callers never alias the board's state.

import { macroTableSize } from "../../model/macros";
import type {
  Action,
  AutoMouseLayerConfig,
  AutoMouseLayerConfigState,
  BehaviorConfig,
  BehaviorOptions,
  ComboDefinition,
  Fork,
  MacroOp,
  Morse,
  MorseHoldTriggerPosition,
  MorseHoldTriggerPositionState,
  MorseProfileEntry,
  PointingCapabilities,
  PointingConfig,
  StateBits,
} from "../../vendor/rynk-wasm/rynk_wasm";
import type {
  BehaviorOps,
  ComboOps,
  ForkOps,
  MacroOps,
  MorseOps,
  PointingOps,
} from "../types";
import { unsupported } from "../unsupported";
import {
  emptyCombo,
  emptyFork,
  emptyMorse,
  emptyMorseProfile,
} from "../../model/slots";
import { latency } from "./latency";
import type { BoardSpec } from "./spec";

// Slot values cross the session boundary in both directions, so every read
// and write clones — callers can never alias the mock's internal state.
const cloneStateBits = (bits: StateBits): StateBits => ({
  modifiers: { ...bits.modifiers },
  leds: { ...bits.leds },
  mouse: { ...bits.mouse },
});

const cloneCombo = (combo: ComboDefinition): ComboDefinition => structuredClone(combo);

const cloneMorse = (morse: Morse): Morse => ({
  profile: { ...morse.profile },
  actions: morse.actions.map(([pattern, action]): [number, Action] => [pattern, action]),
});

const cloneFork = (fork: Fork): Fork => ({
  ...fork,
  match_any: cloneStateBits(fork.match_any),
  match_none: cloneStateBits(fork.match_none),
  kept_modifiers: { ...fork.kept_modifiers },
});

function buildSlots<T>(count: number, empty: () => T, clone: (value: T) => T, seeds?: T[]): T[] {
  const slots = Array.from({ length: count }, empty);
  seeds?.forEach((seed, index) => {
    if (index < count) slots[index] = clone(seed);
  });
  return slots;
}

/** The options a board starts with. The prior-idle time is one setting the
 *  keyboard reports twice (in the timing and in the options), so it comes
 *  from the timing and the two stay equal whichever is written. */
function behaviorOptionsDefaults(spec: BoardSpec): BehaviorOptions {
  const options: BehaviorOptions = structuredClone(
    spec.behaviorOptions ?? {
      tri_layer: undefined,
      combo_prior_idle_ms: undefined,
      oneshot_activate_on_keypress: false,
      oneshot_quick_release: false,
      morse_enable_flow_tap: false,
      morse_prior_idle_ms: 0,
      morse_default_profile: emptyMorseProfile(),
    },
  );
  return { ...options, morse_prior_idle_ms: spec.behavior.morse_prior_idle_time_ms };
}

/** A slot number inside a table, or an error naming it. */
export function checkSlot(index: number, count: number, what: string): number {
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new Error(`${what} slot ${index} out of range`);
  }
  return index;
}

export class MockTables {
  private readonly comboTable: ComboDefinition[] = [];
  private readonly morseTable: Morse[] = [];
  private readonly forkTable: Fork[] = [];
  private macroOps: MacroOp[][] = [];
  private behaviorConfig!: BehaviorConfig;
  private behaviorOptions!: BehaviorOptions;
  private morseProfiles: MorseProfileEntry[] = [];
  private holdTriggerPositions: MorseHoldTriggerPosition[] = [];
  private autoMouseLayers: AutoMouseLayerConfig[] = [];
  private pointingConfig: PointingConfig | null = null;

  private readonly spec: BoardSpec;

  constructor(spec: BoardSpec) {
    this.spec = spec;
    this.reset();
    this.checkHoldTriggerPositions(this.holdTriggerPositions);
  }

  /** Back to what the firmware boots with (a storage reset). */
  reset(): void {
    const caps = this.spec.capabilities;
    this.comboTable.splice(0, this.comboTable.length, ...buildSlots(caps.max_combos, emptyCombo, cloneCombo, this.spec.seedCombos));
    this.morseTable.splice(0, this.morseTable.length, ...buildSlots(caps.max_morses, emptyMorse, cloneMorse, this.spec.seedMorse));
    this.forkTable.splice(0, this.forkTable.length, ...buildSlots(caps.max_forks, emptyFork, cloneFork, this.spec.seedForks));
    this.macroOps = structuredClone(this.spec.seedMacros ?? []);
    this.behaviorConfig = { ...this.spec.behavior };
    this.behaviorOptions = behaviorOptionsDefaults(this.spec);
    this.morseProfiles = structuredClone(this.spec.seedMorseProfiles ?? []);
    this.holdTriggerPositions = structuredClone(this.spec.seedHoldTriggerPositions ?? []);
    this.autoMouseLayers = structuredClone(this.spec.seedAutoMouseLayers ?? []);
    this.pointingConfig = this.spec.pointingConfig ? structuredClone(this.spec.pointingConfig) : null;
  }

  readonly combos: ComboOps = {
    readAll: () => latency(() => this.comboTable.map(cloneCombo)),
    set: (index, combo) =>
      latency(() => {
        const slot = checkSlot(index, this.comboTable.length, "combo");
        const count = "Actions" in combo
          ? combo.Actions.actions.length
          : combo.Positions.positions.length;
        if (count > this.spec.capabilities.max_combo_keys) {
          throw new Error(`combo has ${count} keys, max ${this.spec.capabilities.max_combo_keys}`);
        }
        this.comboTable[slot] = cloneCombo(combo);
      }),
  };

  readonly morse: MorseOps = {
    readAll: () => latency(() => this.morseTable.map(cloneMorse)),
    set: (index, morse) =>
      latency(() => {
        const slot = checkSlot(index, this.morseTable.length, "morse");
        if (morse.actions.length > this.spec.capabilities.max_patterns_per_key) {
          throw new Error(`morse has ${morse.actions.length} patterns, max ${this.spec.capabilities.max_patterns_per_key}`);
        }
        this.morseTable[slot] = cloneMorse(morse);
      }),
  };

  readonly forks: ForkOps = {
    readAll: () => latency(() => this.forkTable.map(cloneFork)),
    set: (index, fork) =>
      latency(() => {
        this.forkTable[checkSlot(index, this.forkTable.length, "fork")] = cloneFork(fork);
      }),
  };

  readonly macros: MacroOps = {
    read: () => latency(() => structuredClone(this.macroOps)),
    write: (data) => latency(() => {
      const caps = this.spec.capabilities;
      if (!caps.macros_writable) throw new Error("device macros are read-only");
      if (data.length > caps.max_macros || macroTableSize(data, caps.max_macros) > caps.macro_space_size) {
        throw new Error("macro capacity exceeded");
      }
      this.macroOps = structuredClone(data);
    }),
  };

  readonly behavior: BehaviorOps = {
    get: () => latency(() => ({ ...this.behaviorConfig })),
    set: (config) =>
      latency(() => {
        this.behaviorConfig = { ...config };
        this.behaviorOptions = { ...this.behaviorOptions, morse_prior_idle_ms: config.morse_prior_idle_time_ms };
      }),
    options: () => latency(() => structuredClone(this.behaviorOptions)),
    setOptions: (options) =>
      latency(() => {
        this.behaviorOptions = structuredClone(options);
        this.behaviorConfig = { ...this.behaviorConfig, morse_prior_idle_time_ms: options.morse_prior_idle_ms };
      }),
    profiles: () =>
      latency(() => ({
        capacity: this.spec.morseProfileCount ?? 8,
        total: this.morseProfiles.length,
        entries: structuredClone(this.morseProfiles),
      })),
    setProfile: (entry) =>
      latency(() => {
        checkSlot(entry.index, this.spec.morseProfileCount ?? 8, "morse profile");
        if (this.morseProfiles.some((item) => item.index !== entry.index && item.name === entry.name)) {
          throw new Error("duplicate morse profile name");
        }
        this.morseProfiles = this.morseProfiles
          .filter((item) => item.index !== entry.index)
          .concat(structuredClone(entry))
          .sort((a, b) => a.index - b.index);
      }),
    deleteProfile: (index) =>
      latency(() => {
        checkSlot(index, this.spec.morseProfileCount ?? 8, "morse profile");
        this.morseProfiles = this.morseProfiles.filter((entry) => entry.index !== index);
        this.holdTriggerPositions = this.holdTriggerPositions.filter(
          (position) => position.profile !== index,
        );
      }),
    holdTriggerPositions: () =>
      latency(
        (): MorseHoldTriggerPositionState => {
          if (this.spec.holdTriggerPositionCapacity === undefined) {
            throw unsupported("runtime hold trigger positions");
          }
          return {
            capacity: this.spec.holdTriggerPositionCapacity,
            positions: structuredClone(this.holdTriggerPositions),
          };
        },
      ),
    setHoldTriggerPositions: (positions) =>
      latency(() => {
        if (this.spec.holdTriggerPositionCapacity === undefined) {
          throw unsupported("runtime hold trigger positions");
        }
        this.checkHoldTriggerPositions(positions);
        this.holdTriggerPositions = structuredClone(positions);
      }),
    autoMouseLayers: () =>
      latency(
        (): AutoMouseLayerConfigState => ({
          capacity: this.spec.autoMouseLayerCapacity ?? 0,
          configs: structuredClone(this.autoMouseLayers),
        }),
      ),
    setAutoMouseLayers: (configs) =>
      latency(() => {
        const capacity = this.spec.autoMouseLayerCapacity ?? 0;
        if (configs.length > capacity) {
          throw new Error(`auto mouse has ${configs.length} layers, capacity ${capacity}`);
        }
        this.autoMouseLayers = structuredClone(configs);
      }),
  };

  readonly pointing: PointingOps = {
    capabilities: () =>
      latency(
        (): PointingCapabilities => ({ mode_flags: this.pointingConfig === null ? 0 : 1 }),
      ),
    get: () =>
      latency(() => {
        if (this.pointingConfig === null) {
          throw unsupported("runtime pointing configuration");
        }
        return structuredClone(this.pointingConfig);
      }),
    set: (config) =>
      latency(() => {
        if (this.pointingConfig === null) {
          throw unsupported("runtime pointing configuration");
        }
        if (config.revision !== this.pointingConfig.revision) {
          throw new Error("pointing configuration revision changed");
        }
        this.pointingConfig = { ...structuredClone(config), revision: config.revision + 1 };
        return structuredClone(this.pointingConfig);
      }),
  };

  private checkHoldTriggerPositions(positions: MorseHoldTriggerPosition[]): void {
    const capacity = this.spec.holdTriggerPositionCapacity ?? 0;
    if (positions.length > capacity) {
      throw new Error(`hold trigger positions has ${positions.length} entries, capacity ${capacity}`);
    }
    for (const position of positions) {
      if (position.profile !== 255) {
        checkSlot(position.profile, this.spec.morseProfileCount ?? 8, "morse profile");
      }
      if (
        !Number.isInteger(position.row) ||
        !Number.isInteger(position.col) ||
        position.row < 0 ||
        position.row >= this.spec.capabilities.num_rows ||
        position.col < 0 ||
        position.col >= this.spec.capabilities.num_cols
      ) {
        throw new Error(`hold trigger position ${position.row},${position.col} out of range`);
      }
    }
  }
}

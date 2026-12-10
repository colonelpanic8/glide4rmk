// The mock backend's engine: a BoardSpec is one simulated device (static
// identity, geometry, topology, defaults; spec.ts); MockSession drives its
// mutable in-memory state behind the RynkSession seam: the keymap, the device
// (Bluetooth, the split link, the matrix, the battery) here, the lighting in
// lighting.ts and the tables and settings in tables.ts. Every op resolves after
// the simulated latency (latency.ts: 5–15 ms in the app, none in tests), and
// topic pushes arrive on timers like a real device's.

import type {
  BatteryStatus,
  ConnectionStatus,
  EncoderAction,
  KeyAction,
  LedIndicator,
  SplitCentralLatencyPolicy,
  SplitCentralLatencyState,
  TopicEvent,
} from "../../vendor/rynk-wasm/rynk_wasm";
import type {
  BehaviorOps,
  ComboOps,
  DeviceOps,
  ForkOps,
  KeymapOps,
  LightingOps,
  LayerMetadata,
  MacroOps,
  MorseOps,
  PointingOps,
  RynkSession,
  SessionKind,
  SessionProvider,
} from "../types";
import { keymapSegments } from "../flash-writes";
import { unsupported } from "../unsupported";
import { noModifiers } from "../../model/slots";
import { absentSurface } from "./absent";
import { latency } from "./latency";
import {
  copyBleProfiles,
  forgetEveryProfile,
  forgetProfile,
  selectProfile,
  type BleProfiles,
} from "./ble";
import { MockLighting } from "./lighting";
import { MockTables } from "./tables";
import type { BoardSpec } from "./spec";

/** The spec a board builds, and the key helpers it builds it with. */
export { hid, layerOn, type BoardSpec, type ExtensionParamSpec } from "./spec";

function layerMetadataDefaults(spec: BoardSpec): LayerMetadata[] {
  const names = spec.layerNames ?? spec.defaultLayers.map((_, layer) => `Layer ${layer}`);
  if (names.length > spec.defaultLayers.length) {
    throw new Error(
      `layer names cover ${names.length} layers, capacity ${spec.defaultLayers.length}`,
    );
  }
  return spec.defaultLayers.map((_, layer) =>
    layer < names.length
      ? { occupied: true, name: names[layer] }
      : { occupied: false, name: "" },
  );
}

function splitLatencyDefaults(spec: BoardSpec): SplitCentralLatencyState | null {
  if (spec.splitCentralLatency) return structuredClone(spec.splitCentralLatency);
  if (!spec.capabilities.is_split || !spec.capabilities.ble_enabled) return null;
  const powered = spec.connection.usb === "Configured";
  return {
    policy: { powered: 0, battery: 1, override_latency: undefined },
    powered,
    effective: powered ? 0 : 1,
  };
}

const BATTERY_PUSH_MS = 30_000;
// While the matrix tester polls, a few random keys toggle every couple of
// seconds; the simulation stops itself once polling goes quiet.
const MATRIX_SIM_MS = 2_000;
const MATRIX_IDLE_MS = 5_000;

class MockSession implements RynkSession {
  readonly kind: SessionKind;
  readonly label: string;
  readonly lighting: LightingOps;
  readonly combos: ComboOps;
  readonly morse: MorseOps;
  readonly forks: ForkOps;
  readonly macros: MacroOps;
  readonly behavior: BehaviorOps;
  readonly pointing: PointingOps;

  private readonly spec: BoardSpec;
  private readonly lightingEngine: MockLighting;
  private readonly tables: MockTables;
  private readonly layers: KeyAction[][];
  private readonly encoders: EncoderAction[][];
  private readonly layerMetadata: LayerMetadata[];
  private base = 0;
  private current = 0;
  private activeLayers = new Set<number>([0]);
  private battery: BatteryStatus;
  private readonly indicator: LedIndicator;
  private ble: BleProfiles;
  private readonly matrixBitmap: Uint8Array;
  private readonly modifiers = noModifiers();
  private splitLatency: SplitCentralLatencyState | null;
  private autoSwitch = false;
  private matrixTimer: ReturnType<typeof setInterval> | null = null;
  private lastMatrixPoll = 0;
  private topicHandler: ((event: TopicEvent) => void) | null = null;
  private disconnectHandler: (() => void) | null = null;
  private batteryTimer: ReturnType<typeof setInterval>;
  private closed = false;

  constructor(spec: BoardSpec, kind: SessionKind = "mock") {
    this.kind = kind;
    this.spec = spec;
    this.label = spec.info.product_name;
    this.layers = structuredClone(spec.defaultLayers);
    this.layerMetadata = layerMetadataDefaults(spec);
    this.base = this.checkLayer(spec.initialDefaultLayer ?? 0);
    this.activeLayers = new Set((spec.initialActiveLayers ?? [this.base]).map((layer) => this.checkLayer(layer)));
    this.activeLayers.add(this.base);
    this.current = Math.max(...this.activeLayers);
    this.encoders = spec.defaultEncoders.map((perLayer) => perLayer.map((action) => ({ ...action })));
    this.lightingEngine = new MockLighting(spec, {
      emit: (event) => this.emit(event),
      activeLayers: () => this.activeLayers,
      closed: () => this.closed,
    });
    // Firmware built without lighting answers every lighting call "unsupported".
    this.lighting = spec.capabilities.lighting_enabled ? this.lightingEngine.ops : absentSurface(this.lightingEngine.ops, "lighting");
    this.tables = new MockTables(spec);
    ({ combos: this.combos, morse: this.morse, forks: this.forks, macros: this.macros, behavior: this.behavior, pointing: this.pointing } = this.tables);
    this.battery = spec.battery;
    this.indicator = { ...spec.ledIndicator };
    this.ble = copyBleProfiles(spec.connection);
    this.matrixBitmap = new Uint8Array(spec.capabilities.num_rows * Math.ceil(spec.capabilities.num_cols / 8));
    this.splitLatency = splitLatencyDefaults(spec);
    this.batteryTimer = setInterval(() => this.pushBattery(), BATTERY_PUSH_MS);
  }

  readonly device: DeviceOps = {
    info: () => latency(() => this.spec.info),
    capabilities: () => latency(() => this.spec.capabilities),
    protocolVersion: () => latency(() => this.spec.protocol),
    buildInfo: () => latency(() => this.spec.build),
    layout: () => latency(() => this.spec.layout),
    battery: () => latency(() => this.battery),
    connectionStatus: () => latency(() => this.connectionStatus()),
    // Bootloader entry drops the link, same as the real device would.
    rebootToBootloader: (target = { kind: "central" }) =>
      latency(() => {
        if (target.kind === "central") {
          this.endForReboot();
        } else if (target.slot < 0 || target.slot >= this.spec.capabilities.num_split_peripherals) {
          throw new Error(`peripheral ${target.slot} out of range`);
        }
      }),
    resetStorage: () =>
      latency(() => {
        this.restoreSpecDefaults();
        this.endForReboot();
      }),
    clearBleProfile: (slot) => latency(() => this.changeBle(forgetProfile(this.ble, this.checkBleProfile(slot)))),
    clearAllBleProfiles: () =>
      latency(() => {
        this.checkBleProfile(0);
        this.changeBle(forgetEveryProfile(this.ble));
      }),
    switchBleProfile: (slot) => latency(() => this.changeBle(selectProfile(this.ble, this.checkBleProfile(slot)))),
    peripheralStatus: (slot) =>
      latency(() => {
        const { num_split_peripherals } = this.spec.capabilities;
        if (!Number.isInteger(slot) || slot < 0 || slot >= num_split_peripherals) {
          throw new Error(`peripheral ${slot} out of range`);
        }
        return { connected: true, battery: this.spec.peripheralBattery ?? "Unavailable" };
      }),
    matrixState: () =>
      latency(() => {
        this.lastMatrixPoll = Date.now();
        this.ensureMatrixSim();
        return { pressed_bitmap: [...this.matrixBitmap] };
      }),
    modifierState: () => latency(() => ({ ...this.modifiers })),
    ledIndicator: () => latency(() => ({ ...this.indicator })),
    splitCentralLatency: () => latency(() => this.readSplitLatency()),
    setSplitCentralLatency: (policy) => latency(() => this.writeSplitLatency(policy)),
    maintenanceMode: () =>
      latency(() =>
        structuredClone(this.spec.maintenanceMode ?? { enabled: true, default_enabled: true }),
      ),
    splitTransport: () =>
      latency(() =>
        structuredClone(
          this.spec.splitTransport ?? {
            auto: false,
            forced: "Auto",
            cable_detected: false,
            wired_active: false,
          },
        ),
      ),
    autoSwitchTransport: () => latency(() => this.autoSwitch),
    setAutoSwitchTransport: (enabled) =>
      latency(() => {
        this.autoSwitch = enabled;
      }),
  };

  /** Keymap flash items stored so far, as RMK stores them: every row segment a
   *  write touches is stored whole, changed or not. */
  storedSegments = 0;

  readonly keymap: KeymapOps = {
    readAll: () =>
      latency(() => this.layers.map((actions, layer) => ({ layer, actions: [...actions] }))),
    replaceAll: (layers) =>
      latency(() => {
        if (layers.length !== this.layers.length) throw new Error("incomplete keymap rewrite");
        for (let layer = 0; layer < layers.length; layer += 1) {
          if (layers[layer].layer !== layer || layers[layer].actions.length !== this.layers[layer].length) {
            throw new Error(`malformed keymap layer ${layer}`);
          }
        }
        for (let layer = 0; layer < layers.length; layer += 1) {
          this.layers[layer] = structuredClone(layers[layer].actions);
          this.storedSegments += keymapSegments(0, layers[layer].actions.length, this.spec.capabilities.num_cols);
        }
      }),
    setKey: (layer, row, col, action) =>
      latency(() => {
        this.layers[this.checkLayer(layer)][this.keyIndex(row, col)] = action;
        this.storedSegments += 1;
      }),
    setRows: (layer, startRow, actions) =>
      latency(() => {
        const cells = this.layers[this.checkLayer(layer)];
        const start = this.keyIndex(startRow, 0);
        if (start + actions.length > cells.length) throw new Error(`row write leaves layer ${layer}`);
        cells.splice(start, actions.length, ...structuredClone(actions));
        this.storedSegments += keymapSegments(start, actions.length, this.spec.capabilities.num_cols);
      }),
    getEncoder: (encoderId, layer) =>
      latency(() => this.encoders[this.checkLayer(layer)][this.checkEncoder(encoderId)]),
    setEncoder: (encoderId, layer, action) =>
      latency(() => {
        this.encoders[this.checkLayer(layer)][this.checkEncoder(encoderId)] = action;
      }),
    currentLayer: () => latency(() => this.current),
    defaultLayer: () => latency(() => this.base),
    layerState: () =>
      latency(() => ({
        defaultLayer: this.base,
        activeLayers: [...this.activeLayers].sort((a, b) => a - b),
        complete: true,
      })),
    setDefaultLayer: (layer) =>
      latency(() => {
        this.base = this.checkLayer(layer);
        this.activeLayers = new Set([this.base]);
        this.current = layer;
        this.emit({ LayerChange: layer });
      }),
    getLayerMetadata: (layer) =>
      latency(() => structuredClone(this.layerMetadata[this.checkLayer(layer)])),
    setLayerMetadata: (layer, metadata) =>
      latency(() => {
        this.checkLayer(layer);
        if (metadata.occupied === (metadata.name.length === 0)) {
          throw new Error("occupied layers must have a name and vacant layers must not");
        }
        this.layerMetadata[layer] = structuredClone(metadata);
      }),
  };

  onTopic(handler: (event: TopicEvent) => void): void {
    this.topicHandler = handler;
  }

  onDisconnect(handler: () => void): void {
    this.disconnectHandler = handler;
  }

  async close(): Promise<void> {
    this.closed = true;
    clearInterval(this.batteryTimer);
    this.lightingEngine.close();
    if (this.matrixTimer !== null) clearInterval(this.matrixTimer);
    this.matrixTimer = null;
  }

  private endForReboot(): void {
    const handler = this.disconnectHandler;
    void this.close();
    handler?.();
  }

  private restoreSpecDefaults(): void {
    this.layers.splice(0, this.layers.length, ...structuredClone(this.spec.defaultLayers));
    this.encoders.splice(0, this.encoders.length, ...structuredClone(this.spec.defaultEncoders));
    this.layerMetadata.splice(0, this.layerMetadata.length, ...layerMetadataDefaults(this.spec));
    this.base = this.checkLayer(this.spec.initialDefaultLayer ?? 0);
    this.activeLayers = new Set((this.spec.initialActiveLayers ?? [this.base]).map((layer) => this.checkLayer(layer)));
    this.activeLayers.add(this.base);
    this.current = Math.max(...this.activeLayers);
    this.lightingEngine.reset();
    this.tables.reset();
    this.ble = copyBleProfiles(this.spec.connection);
    this.splitLatency = splitLatencyDefaults(this.spec);
    this.matrixBitmap.fill(0);
  }

  private connectionStatus(): ConnectionStatus {
    return { ...this.spec.connection, ...copyBleProfiles(this.ble) };
  }

  private changeBle(profiles: BleProfiles): void {
    this.ble = profiles;
    this.emit({ ConnectionChange: this.connectionStatus() });
  }

  private emit(event: TopicEvent): void {
    if (!this.closed) this.topicHandler?.(event);
  }

  private checkLayer(layer: number): number {
    if (!Number.isInteger(layer) || layer < 0 || layer >= this.layers.length) {
      throw new Error(`layer ${layer} out of range`);
    }
    return layer;
  }

  private checkEncoder(encoderId: number): number {
    if (!Number.isInteger(encoderId) || encoderId < 0 || encoderId >= this.spec.capabilities.num_encoders) {
      throw new Error(`encoder ${encoderId} out of range`);
    }
    return encoderId;
  }

  private keyIndex(row: number, col: number): number {
    const { num_rows, num_cols } = this.spec.capabilities;
    if (row < 0 || row >= num_rows || col < 0 || col >= num_cols) {
      throw new Error(`key (${row},${col}) out of range`);
    }
    return row * num_cols + col;
  }

  private checkBleProfile(slot: number): number {
    const { num_ble_profiles } = this.spec.capabilities;
    if (!Number.isInteger(slot) || slot < 0 || slot >= num_ble_profiles) {
      throw new Error(`BLE profile ${slot} out of range`);
    }
    return slot;
  }

  private readSplitLatency(): SplitCentralLatencyState {
    if (!this.splitLatency) throw unsupported("split central latency policy");
    return structuredClone(this.splitLatency);
  }

  private writeSplitLatency(policy: SplitCentralLatencyPolicy): SplitCentralLatencyState {
    if (!this.splitLatency) throw unsupported("split central latency policy");
    for (const value of [policy.powered, policy.battery, policy.override_latency]) {
      if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > 499)) {
        throw new Error("split central latency values must be integers from 0 to 499");
      }
    }
    this.splitLatency = {
      ...this.splitLatency,
      policy: { ...policy },
      effective:
        policy.override_latency ??
        (this.splitLatency.powered ? policy.powered : policy.battery),
    };
    return this.readSplitLatency();
  }

  /** Lazily start the press simulation; it winds down once polling stops. */
  private ensureMatrixSim(): void {
    if (this.matrixTimer !== null || this.closed) return;
    this.matrixTimer = setInterval(() => {
      if (Date.now() - this.lastMatrixPoll > MATRIX_IDLE_MS) {
        clearInterval(this.matrixTimer!);
        this.matrixTimer = null;
        this.matrixBitmap.fill(0);
        return;
      }
      this.matrixBitmap.fill(0);
      // Hold down a few real keys (never matrix holes) until the next tick.
      const keys = this.spec.topology.keys;
      const bytesPerRow = Math.ceil(this.spec.capabilities.num_cols / 8);
      const presses = 1 + Math.floor(Math.random() * 3);
      for (let press = 0; press < presses; press++) {
        const { row, col } = keys[Math.floor(Math.random() * keys.length)];
        this.matrixBitmap[row * bytesPerRow + (col >> 3)] |= 1 << (col & 7);
      }
    }, MATRIX_SIM_MS);
  }

  private pushBattery(): void {
    if (this.battery !== "Unavailable" && this.battery.Available.charge_state === "Discharging") {
      const level = this.battery.Available.level;
      if (level !== undefined && level > 5) {
        this.battery = { Available: { charge_state: "Discharging", level: level - 1 } };
      }
    }
    this.emit({ BatteryStatusChange: this.battery });
  }
}

/** Keymap flash items a simulated board has stored so far (for tests of how much a write costs). */
export function storedSegmentsOf(session: RynkSession): number {
  if (!(session instanceof MockSession)) throw new Error("only a simulated board counts stored segments");
  return session.storedSegments;
}

export function mockProvider(spec: BoardSpec): SessionProvider {
  const open = () => latency<RynkSession>(() => new MockSession(spec));
  return {
    kind: "mock",
    title: spec.title,
    description: spec.description,
    available: () => true,
    connect: open,
    reconnect: open,
  };
}

/** Open the same mutable in-memory engine without presenting it as a demo. */
export function memorySession(spec: BoardSpec, kind: SessionKind = "offline"): RynkSession {
  return new MockSession(spec, kind);
}

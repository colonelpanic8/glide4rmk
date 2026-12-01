// RynkSession over a live wasm RynkClient and a RynkByteLink — the shared
// core of every transport (WebHID, Web Serial, Web Bluetooth, native Tauri
// HID and BLE). Transports supply the link plus a disconnect watcher;
// everything protocol-shaped lives here and in its parts: the request
// watchdog (link-watchdog.ts), the keymap and tables (link-keymap.ts) and the
// lighting surface (link-lighting.ts, link-lighting-reads.ts).
//
// The protocol allows one request in flight (next_topic is the sanctioned
// exception: one parked pull runs alongside one request), so every op goes
// through a serializing queue. A topic pump runs from construction until the
// link dies; multi-message operations (keymap sweep, topology read, overlay
// transaction) hold the queue for their whole critical section.

import type {
  DeviceCapabilities,
  LightingCapabilities,
  PointingConfig,
  RynkClient,
  TopicEvent,
} from "../vendor/rynk-wasm/rynk_wasm";
import type {
  BehaviorOps,
  ComboOps,
  DeviceOps,
  ForkOps,
  KeymapOps,
  LightingOps,
  MacroOps,
  MorseOps,
  PointingOps,
  RynkSession,
  SessionKind,
} from "./types";
import type { RynkByteLink } from "./rynk-link";
import { sessionLog, type SessionLog } from "./diagnostics";
import { hasLightingFeature } from "./lighting-features";
import { unsupported } from "./unsupported";
import { retryBusy } from "./flash-writes";
import { FLASH_TIMEOUT_MS, REQUEST_TIMEOUT_MS, watchdogClient } from "./link-watchdog";
import {
  readAllLayers,
  readCombos,
  readForks,
  readLayerState,
  readMacroRegion,
  readMorse,
  replaceAllLayers,
  writeMacroRegion,
  writeRows,
  type KeymapLink,
} from "./link-keymap";
import { lightingOps, type LightingLink } from "./link-lighting";

/** Transport-specific pieces a LinkSession cannot know itself. */
export interface LinkSessionHooks {
  kind: SessionKind;
  /**
   * Start watching the transport for surprise device loss. `onUnplug` must be
   * called when the device disappears out from under the session; the
   * returned function stops watching (called from `close()`).
   */
  watchDisconnect(onUnplug: () => void): () => void;
  /** Override the request watchdog (tests). Defaults to REQUEST_TIMEOUT_MS. */
  requestTimeoutMs?: number;
  /** Override the budget for requests that may wait on flash (tests).
   *  Defaults to FLASH_TIMEOUT_MS, or to `requestTimeoutMs` when that is set. */
  flashTimeoutMs?: number;
  /** Where to record the request trace. Defaults to the shared sessionLog. */
  log?: SessionLog;
}

export class LinkSession implements RynkSession {
  readonly kind: SessionKind;
  readonly label: string;
  readonly device: DeviceOps;
  readonly keymap: KeymapOps;
  readonly lighting: LightingOps;
  readonly combos: ComboOps;
  readonly morse: MorseOps;
  readonly forks: ForkOps;
  readonly macros: MacroOps;
  readonly behavior: BehaviorOps;
  readonly pointing: PointingOps;

  private readonly client: RynkClient;
  private readonly link: RynkByteLink;
  private readonly unwatchDisconnect: () => void;
  private readonly log: SessionLog;
  private readonly pumpDone: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;
  private closing: Promise<void> | null = null;
  // Both capability records are fixed for the life of the firmware build, so
  // one read serves the session. (The lighting record's topology_revision is
  // the one field that can move; readers that pin on it fetch it fresh.)
  private caps: Promise<DeviceCapabilities> | null = null;
  private lightingCaps: Promise<LightingCapabilities> | null = null;
  private topicHandler: ((event: TopicEvent) => void) | null = null;
  private disconnectHandler: (() => void) | null = null;

  constructor(client: RynkClient, link: RynkByteLink, hooks: LinkSessionHooks) {
    // Every op below closes over this binding, so the watchdog has to replace
    // it before any of them are built.
    const requestTimeoutMs = hooks.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
    client = watchdogClient(client, {
      timeoutMs: requestTimeoutMs,
      flashTimeoutMs:
        hooks.flashTimeoutMs ?? (hooks.requestTimeoutMs === undefined ? FLASH_TIMEOUT_MS : requestTimeoutMs),
      onTimeout: () => this.failLink(),
      log: hooks.log ?? sessionLog,
      assertOpen: () => this.assertOpen(),
    });
    this.log = hooks.log ?? sessionLog;
    this.log.event(`session opened on ${hooks.kind} (${link.label})`);
    this.client = client;
    this.link = link;
    this.kind = hooks.kind;
    this.label = link.label;

    this.unwatchDisconnect = hooks.watchDisconnect(() => {
      this.log.event("device unplugged");
      this.endDisconnected();
    });
    this.pumpDone = this.pumpTopics();

    this.device = {
      info: () => this.run(() => client.get_device_info()),
      capabilities: () => this.run(() => this.capabilities()),
      protocolVersion: () => this.run(() => client.get_version()),
      buildInfo: () => this.run(() => client.get_build_info()),
      layout: () => this.run(() => client.get_layout()),
      battery: () => this.run(() => client.get_battery_status()),
      connectionStatus: () => this.run(() => client.get_connection_status()),
      rebootToBootloader: (target = { kind: "central" }) => this.run(() =>
        target.kind === "central"
          ? client.bootloader_jump()
          : client.peripheral_bootloader_jump(target.slot)
      ),
      // The firmware reboots itself once the erase finishes; a host-sent
      // reboot would race the erase and win, leaving the store intact.
      resetStorage: () => this.run(() => client.storage_reset("Full")),
      clearBleProfile: (slot) => this.run(() => client.clear_ble_profile(slot)),
      clearAllBleProfiles: () => this.run(() => client.clear_all_ble_profiles()),
      switchBleProfile: (slot) => this.run(() => client.switch_ble_profile(slot)),
      peripheralStatus: (slot) => this.run(() => client.get_peripheral_status(slot)),
      matrixState: () => this.run(() => client.get_matrix_state()),
      modifierState: () => this.run(() => client.get_modifier_state()),
      ledIndicator: () => this.run(() => client.get_led_indicator()),
      splitCentralLatency: () => this.run(() => client.get_split_central_latency()),
      setSplitCentralLatency: (policy) =>
        this.run(() => client.set_split_central_latency(policy)),
      maintenanceMode: () => this.run(() => client.get_maintenance_mode()),
      splitTransport: () => this.run(() => client.get_split_transport()),
      autoSwitchTransport: () => this.run(() => client.get_auto_switch_transport()),
      setAutoSwitchTransport: (enabled) => this.run(() => client.set_auto_switch_transport(enabled)),
    };

    const keys: KeymapLink = { client, capabilities: () => this.capabilities() };
    this.keymap = {
      readAll: () => this.run(() => readAllLayers(keys)),
      replaceAll: (layers) => this.run(() => replaceAllLayers(keys, layers)),
      setKey: (layer, row, col, action) =>
        this.run(() => retryBusy(() => client.set_key(layer, row, col, action))),
      setRows: (layer, startRow, actions) =>
        this.run(() => writeRows(keys, layer, startRow, actions)),
      getEncoder: (encoderId, layer) => this.run(() => client.get_encoder(encoderId, layer)),
      setEncoder: (encoderId, layer, action) =>
        this.run(() => client.set_encoder(encoderId, layer, action)),
      currentLayer: () => this.run(() => client.get_current_layer()),
      defaultLayer: () => this.run(() => client.get_default_layer()),
      layerState: () => this.run(() => readLayerState(keys)),
      setDefaultLayer: (layer) => this.run(() => client.set_default_layer(layer)),
      getLayerMetadata: (layer) => this.run(() => client.get_layer_metadata(layer)),
      setLayerMetadata: (layer, metadata) =>
        this.run(() => client.set_layer_metadata(layer, metadata)),
    };

    this.lighting = lightingOps(this.lightingLink(), (operation) => this.run(operation));

    this.combos = {
      readAll: () => this.run(() => readCombos(keys)),
      set: (index, combo) => this.run(() => client.set_combo_definition(index, combo)),
    };

    this.morse = {
      readAll: () => this.run(() => readMorse(keys)),
      set: (index, morse) => this.run(() => client.set_morse(index, morse)),
    };

    this.forks = {
      readAll: () => this.run(() => readForks(keys)),
      set: (index, fork) => this.run(() => client.set_fork(index, fork)),
    };

    this.macros = {
      read: () => this.run(() => readMacroRegion(keys)),
      write: (data) => this.run(() => writeMacroRegion(keys, data)),
    };

    this.behavior = {
      get: () => this.run(() => client.get_behavior()),
      set: (config) => this.run(() => client.set_behavior(config)),
      options: () => this.run(() => client.get_behavior_options()),
      setOptions: (options) => this.run(() => client.set_behavior_options(options)),
      profiles: () => this.run(() => client.read_morse_profile_state()),
      setProfile: (entry) => this.run(() => client.set_morse_profile_entry({ entry })),
      deleteProfile: (index) => this.run(() => client.delete_morse_profile(index)),
      holdTriggerPositions: () =>
        this.run(() => client.get_morse_hold_trigger_positions()),
      setHoldTriggerPositions: (positions) =>
        this.run(() => client.set_morse_hold_trigger_positions({ positions })),
      autoMouseLayers: () => this.run(() => client.get_auto_mouse_layer_configs()),
      setAutoMouseLayers: (configs) =>
        this.run(() => client.set_auto_mouse_layer_configs({ configs })),
    };

    this.pointing = {
      capabilities: () => this.run(() => client.get_pointing_capabilities()),
      get: () => this.run(() => client.get_pointing_config()),
      set: (config: PointingConfig) => this.run(() => client.set_pointing_config(config)),
    };
  }

  onTopic(handler: (event: TopicEvent) => void): void {
    this.topicHandler = handler;
  }

  onDisconnect(handler: () => void): void {
    this.disconnectHandler = handler;
  }

  close(): Promise<void> {
    this.closing ??= this.finishClose();
    return this.closing;
  }

  private async finishClose(): Promise<void> {
    this.closed = true;
    this.log.event("session closed");
    this.unwatchDisconnect();
    // Ending the link rejects the parked next_topic and any in-flight
    // request; only free the wasm handle once both have settled.
    this.link.end();
    try {
      await this.link.close();
    } finally {
      await this.queue;
      await this.pumpDone;
      this.client.free();
    }
  }

  /** Tear down a link we can no longer trust: ending it rejects the parked
   *  topic pull and any in-flight request, and the UI is told the device is
   *  gone so it can offer a reconnect. */
  private failLink(): void {
    this.log.event("link ended after a request timed out — the device stopped answering");
    this.endDisconnected();
  }

  private endDisconnected(): void {
    if (this.closed) return;
    this.closed = true;
    this.link.end();
    this.disconnectHandler?.();
  }

  private assertOpen(): void {
    if (this.closed) throw new Error("Session is closed");
  }

  /** Serialize ops: the protocol allows a single request in flight. */
  private run<T>(op: () => Promise<T>): Promise<T> {
    if (this.closed) return Promise.reject(new Error("Session is closed"));
    const next = this.queue.then(() => {
      this.assertOpen();
      return op();
    });
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private async pumpTopics(): Promise<void> {
    for (;;) {
      let event: TopicEvent;
      try {
        event = await this.client.next_topic();
      } catch {
        return; // link died or session closed
      }
      if (this.closed) return;
      this.topicHandler?.(event);
    }
  }

  private capabilities(): Promise<DeviceCapabilities> {
    this.caps ??= this.client.get_capabilities().catch((error: unknown) => {
      this.caps = null; // a failed read must not poison every later op
      throw error;
    });
    return this.caps;
  }

  private lightingCapabilities(): Promise<LightingCapabilities> {
    this.lightingCaps ??= this.client.get_lighting_capabilities().catch((error: unknown) => {
      this.lightingCaps = null;
      throw error;
    });
    return this.lightingCaps;
  }

  private async hasLightingFeature(flag: number): Promise<boolean> {
    return hasLightingFeature(await this.lightingCapabilities(), flag);
  }

  /** Feature-gate before touching an endpoint: firmware predating it would
   *  reject the unknown request with an opaque protocol error, whereas this
   *  rejection is one `isUnsupportedError` recognizes. */
  private async requireLightingFeature(flag: number, what: string): Promise<void> {
    if (!(await this.hasLightingFeature(flag))) throw unsupported(what);
  }

  private lightingLink(): LightingLink {
    return {
      client: this.client,
      lightingCapabilities: () => this.lightingCapabilities(),
      hasLightingFeature: (flag) => this.hasLightingFeature(flag),
      requireLightingFeature: (flag, what) => this.requireLightingFeature(flag, what),
    };
  }
}

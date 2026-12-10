// What a simulated board is made of: its identity, geometry, topology, the
// defaults it boots with and which optional surfaces its firmware has. Each
// board (glove80.ts, plain36.ts …) and each layout file's board builds one;
// MockSession runs it (board.ts).

import type {
  AutoMouseLayerConfig,
  BatteryStatus,
  BehaviorConfig,
  BehaviorOptions,
  BuildInfo,
  ComboDefinition,
  ConnectionStatus,
  DeviceCapabilities,
  DeviceInfo,
  EncoderAction,
  Fork,
  HidKeyCode,
  KeyAction,
  LayoutInfo,
  LedIndicator,
  LightingBackgroundState,
  LightingConditionalSceneCell,
  LightingControls,
  LightingExtensionState,
  LightingLayerPolicy,
  LightingOutputModeState,
  LightingSceneCell,
  MacroOp,
  MaintenanceMode,
  Morse,
  MorseHoldTriggerPosition,
  MorseProfileEntry,
  PointingConfig,
  ProtocolVersion,
  SplitCentralLatencyState,
  SplitTransportState,
} from "../../vendor/rynk-wasm/rynk_wasm";
import type { LightingTopology, OtherHalf, RuntimeLightingRule } from "../types";

export interface BoardSpec {
  title: string;
  description: string;
  info: DeviceInfo;
  capabilities: DeviceCapabilities;
  protocol: ProtocolVersion;
  build: BuildInfo;
  connection: ConnectionStatus;
  layout: LayoutInfo;
  topology: LightingTopology;
  /** Layer-major, row-major defaults; num_layers × (num_rows × num_cols). */
  defaultLayers: KeyAction[][];
  /** Occupied logical layer names. Remaining fixed-capacity slots are vacant. */
  layerNames?: string[];
  /** Initial authoritative layer state. The default layer is always added to
   * the active set. */
  initialDefaultLayer?: number;
  initialActiveLayers?: number[];
  /** Per-layer encoder defaults; [layer][encoderId]. */
  defaultEncoders: EncoderAction[][];
  battery: BatteryStatus;
  brightness: number;
  background: LightingBackgroundState;
  behavior: BehaviorConfig;
  behaviorOptions?: BehaviorOptions;
  /** Runtime tap-hold profile capacity. Defaults to eight slots. */
  morseProfileCount?: number;
  seedMorseProfiles?: MorseProfileEntry[];
  /** Total entries across the default and all profile-specific position lists.
   *  Omit to simulate firmware predating this runtime surface. */
  holdTriggerPositionCapacity?: number;
  seedHoldTriggerPositions?: MorseHoldTriggerPosition[];
  autoMouseLayerCapacity?: number;
  seedAutoMouseLayers?: AutoMouseLayerConfig[];
  ledIndicator: LedIndicator;
  /** Battery each split peripheral reports; wired halves say `"Unavailable"`. */
  peripheralBattery?: BatteryStatus;
  /** Pre-programmed slots, filling the table from slot 0. */
  seedCombos?: ComboDefinition[];
  seedMorse?: Morse[];
  seedForks?: Fork[];
  /** Initial macro operations by slot. */
  seedMacros?: MacroOp[][];
  /** Max stored layer-scene cells; 0/absent simulates pre-scene firmware. */
  sceneCapacity?: number;
  /** The different lights (effects) the scene table holds at once; absent: no limit. */
  sceneEffectCapacity?: number;
  /** A split board's other half, as its replication status reports it; absent: one piece, nothing to report. */
  otherHalf?: OtherHalf;
  /** Scene cells stored "in flash" when the session opens. */
  seedScenes?: LightingSceneCell[];
  /** Immutable board defaults compiled into the simulated firmware. Omit to
   *  simulate firmware predating compiled-scene readback; [] is supported. */
  compiledScenes?: LightingSceneCell[];
  compiledScenePolicy?: LightingLayerPolicy;
  /** Mutable runtime layer policy when the session opens. */
  initialLayerPolicy?: LightingLayerPolicy;
  /** Immutable conditional rules and controls compiled from keyboard.toml. */
  conditionalScenes?: LightingConditionalSceneCell[];
  lightingControls?: LightingControls;
  /** Max cells in the mutable ordered conditional table; 0/absent simulates
   *  firmware without RUNTIME_CONDITIONAL_SCENES. */
  runtimeConditionalCapacity?: number;
  /** Runtime conditional cells stored "in flash" when the session opens, in
   *  composition order. */
  seedRuntimeConditionalScenes?: RuntimeLightingRule[];
  /** Advertise the extended conditional cell, so rules may carry connection
   *  and effects predicates. Firmware without it stores the base cell only. */
  runtimeConditionalPredicates?: boolean;
  /** Three-state output policy readback. Omit for older simulated firmware. */
  lightingOutputMode?: LightingOutputModeState;
  /** Omit to simulate firmware without runtime pointing configuration. */
  pointingConfig?: PointingConfig;
  /** Host-selectable extension effect pack (static name lists plus the boot
   *  selection). Omit to simulate firmware without EXTENSION_EFFECTS. */
  extensionEffects?: {
    effects: string[];
    palettes: string[];
    initial: LightingExtensionState;
    /** Omit to simulate pre-layering firmware; null enables layering with no
     * overlay, and a number selects that effect initially. */
    overlay?: number | null;
    /** Generic per-effect parameters, keyed by effect index. Effects absent
     *  from the map advertise none. Omit the whole map to simulate firmware
     *  with an effect pack but no parameter surface. */
    params?: Record<number, ExtensionParamSpec[]>;
    /** Runs uploaded effect programs, as the MoErgo firmware's `custom-effects` does. */
    programs?: boolean;
  };
  /** Runtime split-link policy; defaults to 0/1/automatic on split BLE boards. */
  splitCentralLatency?: SplitCentralLatencyState;
  maintenanceMode?: MaintenanceMode;
  splitTransport?: SplitTransportState;
}

/** A firmware-declared parameter: a name, its bounds, and its reset value.
 *  The live value lives on the board, seeded from `default`. */
export interface ExtensionParamSpec {
  name: string;
  min: number;
  max: number;
  default: number;
}

export function hid(code: HidKeyCode): KeyAction {
  return { Single: { Key: { Hid: code } } };
}

export function layerOn(layer: number): KeyAction {
  return { Single: { LayerOn: layer } };
}

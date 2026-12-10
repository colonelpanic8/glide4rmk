// What the keyboard reports about itself while it is open: power, links, the
// layers it has on and the modifiers and LEDs the computer sees. Read at
// connect, then kept current by its topic reports; never drafted, never sent,
// outside the history (docs/adr/0032-workbench-state-groups.md). Pure.

import type {
  BatteryStatus,
  BleStatus,
  ConnectionStatus,
  LedIndicator,
  MaintenanceMode,
  ModifierCombination,
  SplitTransportState,
} from "../vendor/rynk-wasm/rynk_wasm";

// The report types screens use, named here so that screens never import the
// generated wire package (src/architecture/boundaries.ts).
export type {
  BatteryStatus,
  /** A BLE profile's state and whether it is bonded. */
  BleStatus,
  /** USB state, every BLE profile, the selected one and the preferred transport. */
  ConnectionStatus,
  /** Live and compiled-default host maintenance policy. */
  MaintenanceMode,
  /** A split half: whether it is linked, and its battery. */
  PeripheralStatus,
  /** Live automatic wired/BLE split-link selector state. */
  SplitTransportState,
} from "../vendor/rynk-wasm/rynk_wasm";

/** A split keyboard's other half: showing the lights the keyboard holds
 *  (`current`), still on older ones (`behind`), or not linked to it. */
export type OtherHalf = "current" | "behind" | "unlinked";

export interface DeviceReports {
  battery: BatteryStatus;
  /** The first split half's battery as read at connect. The firmware has no
   *  topic for it, so it is not kept current while the keyboard is open. */
  peripheralBattery: BatteryStatus;
  connection: ConnectionStatus | null;
  /** Live host maintenance state; null when unsupported or offline. */
  maintenanceMode: MaintenanceMode | null;
  /** Live automatic split-link selector state; null when unsupported, not split or offline. */
  splitTransport: SplitTransportState | null;
  /** Highest-precedence active layer, derived from `activeLayers`. */
  currentLayer: number;
  activeLayers: number[];
  /** Whether the layer report covered every layer (older firmware reports fewer). */
  layerStateComplete: boolean;
  ledIndicator: LedIndicator | null;
  /** Authoritative resolved HID modifiers; null enables the legacy matrix fallback. */
  modifierState: ModifierCombination | null;
  /** The other half as last checked, after a send that changed lights or on
   *  asking; null before that, or where the keyboard does not say. */
  otherHalf: OtherHalf | null;
}

/** Human summary of the keyboard's host maintenance lock. */
export function describeMaintenanceMode(mode: MaintenanceMode): string {
  const live = mode.enabled ? "unlocked" : "locked";
  if (mode.enabled === mode.default_enabled) return live;
  return `${live} · default ${mode.default_enabled ? "unlocked" : "locked"}`;
}

/** Human summary of an automatic wired/BLE split link; null when the board has none (`!auto`). */
export function describeSplitTransport(state: SplitTransportState | null): string | null {
  if (!state || !state.auto) return null;
  const link = state.wired_active ? "wired" : "Bluetooth";
  const force =
    state.forced === "Auto"
      ? "auto"
      : state.forced === "Wired"
        ? "forced wired"
        : "forced Bluetooth";
  const parts = [link, force];
  if (!state.wired_active && state.cable_detected) parts.push("cable detected");
  return parts.join(" · ");
}

/** The selected BLE profile: its slot, its state and whether it is bonded. */
export interface SelectedBle extends BleStatus {
  profile: number;
}

/** The profile the keyboard has selected, from its connection report. */
export function selectedBle(connection: ConnectionStatus): SelectedBle {
  const own = connection.ble[connection.selected] ?? { state: "Inactive", bonded: false };
  return { ...own, profile: connection.selected };
}

/** The keyboard's live reports, as screens and io read them. */
export function deviceOf(state: { readonly device: DeviceReports }): DeviceReports {
  return state.device;
}

/** The reports with `parts` as the keyboard now gives them. */
export function withDevice<S extends { readonly device: DeviceReports }>(state: S, parts: Partial<DeviceReports>): S {
  return { ...state, device: { ...state.device, ...parts } };
}

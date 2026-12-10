import { describe, expect, it } from "vitest";
import {
  describeMaintenanceMode,
  describeSplitTransport,
  deviceOf,
  withDevice,
  type DeviceReports,
} from "./device-state";

const reports: DeviceReports = {
  battery: "Unavailable",
  peripheralBattery: "Unavailable",
  connection: null,
  maintenanceMode: null,
  splitTransport: null,
  currentLayer: 0,
  activeLayers: [0],
  layerStateComplete: true,
  ledIndicator: null,
  modifierState: null,
  otherHalf: null,
};

describe("device reports", () => {
  it("take the parts a report gives and keep the rest", () => {
    const state = { device: reports, other: 1 };
    const next = withDevice(state, { activeLayers: [0, 2], currentLayer: 2 });
    expect(deviceOf(next)).toEqual({ ...reports, activeLayers: [0, 2], currentLayer: 2 });
    expect(next.other).toBe(1);
    expect(deviceOf(state)).toBe(reports);
  });

  it("summarises maintenance mode with its default when the two differ", () => {
    expect(describeMaintenanceMode({ enabled: true, default_enabled: true })).toBe("unlocked");
    expect(describeMaintenanceMode({ enabled: false, default_enabled: false })).toBe("locked");
    expect(describeMaintenanceMode({ enabled: false, default_enabled: true })).toBe("locked · default unlocked");
    expect(describeMaintenanceMode({ enabled: true, default_enabled: false })).toBe("unlocked · default locked");
  });

  it("summarises automatic split transport and hides non-auto boards", () => {
    expect(describeSplitTransport(null)).toBeNull();
    expect(describeSplitTransport({ auto: false, forced: "Auto", cable_detected: false, wired_active: false })).toBeNull();
    expect(describeSplitTransport({ auto: true, forced: "Auto", cable_detected: true, wired_active: true })).toBe("wired · auto");
    expect(describeSplitTransport({ auto: true, forced: "Wired", cable_detected: true, wired_active: true })).toBe("wired · forced wired");
    expect(describeSplitTransport({ auto: true, forced: "Auto", cable_detected: false, wired_active: false })).toBe("Bluetooth · auto");
    expect(describeSplitTransport({ auto: true, forced: "Ble", cable_detected: true, wired_active: false })).toBe("Bluetooth · forced Bluetooth · cable detected");
  });
});

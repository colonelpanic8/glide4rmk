// Device settings (ADR 0056): what the keyboard's radio, split link, power and
// reboot do. They are not the layout: no layout file and no `KeyboardImage`
// keeps them, so they skip the draft, Undo and Guard and reach the keyboard at
// once in both modes. Each refuses what the keyboard lacks and a file; the
// Bluetooth ones read the connection back, so a screen only shows it. The only
// io part that writes `session.device` (src/architecture/live-writes.ts).

import type { SplitCentralLatencyPolicy, SplitCentralLatencyState } from "../session/types";
import { errorMessage } from "../session/errors";
import { isUnsupportedError } from "../session/unsupported";
import { readBleStatus } from "./ble-status";
import type { IoContext, IoWriteResult, WorkbenchIo } from "./io";

export type DeviceIo = Pick<
  WorkbenchIo,
  | "switchBleProfile"
  | "forgetBleProfile"
  | "forgetAllBleProfiles"
  | "setFollowCable"
  | "setSplitLatency"
  | "refreshDeviceState"
  | "rebootToBootloader"
  | "resetStorage"
>;

export type SplitLatencyResult = { ok: true; state: SplitCentralLatencyState } | { ok: false; message: string };

const refused = (message: string): { ok: false; message: string } => ({ ok: false, message });

export function deviceIo({ session, dispatch, features }: IoContext): DeviceIo {
  const offline = () => session.kind === "offline";
  let maintenanceSupported = !offline();
  let splitTransportSupported = !offline() && features.splitHalves > 0;
  /** Why a Bluetooth setting cannot go; null when it may. */
  const noBluetooth = (slot?: number): string | null => {
    if (offline()) return "Bluetooth settings need a connected keyboard";
    if (features.bleProfiles === 0) return "This keyboard has no Bluetooth";
    if (slot !== undefined && !(Number.isInteger(slot) && slot >= 0 && slot < features.bleProfiles)) {
      return `This keyboard has no Bluetooth profile ${slot}`;
    }
    return null;
  };
  /** Re-reads maintenance mode and split transport; unsupported endpoints latch off, transient failures keep the last known state. */
  const refreshDeviceState = async (): Promise<void> => {
    if (offline() || (!maintenanceSupported && !splitTransportSupported)) return;
    const readMaintenance = maintenanceSupported
      ? session.device.maintenanceMode().catch((error) => {
          if (isUnsupportedError(error)) maintenanceSupported = false;
          return undefined;
        })
      : Promise.resolve(undefined);
    const readSplit = splitTransportSupported
      ? session.device.splitTransport().catch((error) => {
          if (isUnsupportedError(error)) splitTransportSupported = false;
          return undefined;
        })
      : Promise.resolve(undefined);
    const [maintenanceMode, splitTransport] = await Promise.all([readMaintenance, readSplit]);
    if (maintenanceMode !== undefined || splitTransport !== undefined) {
      dispatch({ type: "deviceStateRefreshed", maintenanceMode, splitTransport });
    }
  };
  /** Runs one write; the connection read back (waiting for `expected` to be selected) when asked. */
  const write = async (call: () => Promise<unknown>, readBack: { expected?: number } | null): Promise<IoWriteResult> => {
    try {
      await call();
      if (readBack) dispatch({ type: "topicConnection", connection: (await readBleStatus(session, readBack.expected)).connection });
      return { ok: true };
    } catch (error) {
      return refused(errorMessage(error));
    }
  };

  return {
    switchBleProfile(slot) {
      const no = noBluetooth(slot);
      return no ? Promise.resolve(refused(no)) : write(() => session.device.switchBleProfile(slot), { expected: slot });
    },
    forgetBleProfile(slot) {
      const no = noBluetooth(slot);
      return no ? Promise.resolve(refused(no)) : write(() => session.device.clearBleProfile(slot), {});
    },
    forgetAllBleProfiles() {
      const no = noBluetooth();
      return no ? Promise.resolve(refused(no)) : write(() => session.device.clearAllBleProfiles(), {});
    },
    async setFollowCable(enabled) {
      const no = noBluetooth();
      if (no) return refused(no);
      const result = await write(() => session.device.setAutoSwitchTransport(enabled), null);
      if (result.ok) await refreshDeviceState();
      return result;
    },
    async setSplitLatency(policy: SplitCentralLatencyPolicy): Promise<SplitLatencyResult> {
      if (offline()) return refused("The split link needs a connected keyboard");
      if (features.splitHalves === 0 || features.bleProfiles === 0) return refused("This keyboard has no wireless split link");
      try {
        const state = await session.device.setSplitCentralLatency(policy);
        await refreshDeviceState();
        return { ok: true, state };
      } catch (error) {
        return refused(errorMessage(error));
      }
    },
    refreshDeviceState,
    rebootToBootloader(target) {
      return session.device.rebootToBootloader(target);
    },
    resetStorage() {
      return session.device.resetStorage();
    },
  };
}

// BLE profile slots and split-peripheral status.

import { useEffect, useState } from "react";
import { selectedBle, type PeripheralStatus } from "../../model/device-state";
import { errorMessage } from "../../session/errors";
import { useDevice, useWorkbench } from "../state";
import { Button, Chip, Panel, SectionLabel, cx } from "../kit";
import { BatteryGlyph, BleIcon } from "../icons";
import { readBleStatus } from "../../workbench";
import { bleProfilesOf } from "../../capabilities";
import { useCapabilities, useOffer } from "../use-capabilities";
import { useTerms } from "../terms";

const BLE_STATE_LABEL: Record<string, string> = {
  Advertising: "Advertising",
  Connected: "Connected",
  Inactive: "Inactive",
};

export function BleCard() {
  const { bundle, dispatch, io } = useWorkbench();
  const term = useTerms();
  const device = useDevice();
  const { session } = bundle;
  const capabilities = useCapabilities();
  const profiles = bleProfilesOf(capabilities);
  // The peripheral halves beside the central one; 0 on a board that is not split.
  const halves = useOffer("device.peripherals").offered ? (capabilities.get("split")?.slots ?? 0) : 0;
  const [peripherals, setPeripherals] = useState<Array<PeripheralStatus | null>>([]);
  const [arming, setArming] = useState<number | null>(null);
  const [armingAll, setArmingAll] = useState(false);
  const [clearing, setClearing] = useState<number | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const [switching, setSwitching] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The connection topic carries BLE state, so the card reads what the rest of
  // the workbench already has instead of keeping a second, staler copy.
  const status = device.connection ? selectedBle(device.connection) : null;

  useEffect(() => {
    if (device.connection !== null) return;
    let cancelled = false;
    readBleStatus(session).then(
      (result) => {
        if (!cancelled) dispatch({ type: "topicConnection", connection: result.connection });
      },
      (error) => { if (!cancelled) setError(errorMessage(error)); },
    );
    return () => { cancelled = true; };
  }, [session, device.connection, dispatch]);

  useEffect(() => {
    if (halves === 0) return;
    let cancelled = false;
    setPeripherals(Array.from({ length: halves }, () => null));
    for (let slot = 0; slot < halves; slot++) {
      session.device.peripheralStatus(slot).then(
        (peripheral) => {
          if (!cancelled) {
            setPeripherals((prev) => prev.map((v, i) => (i === slot ? peripheral : v)));
          }
        },
        () => {},
      );
    }
    return () => {
      cancelled = true;
    };
  }, [session, halves]);

  const busy = switching !== null || clearing !== null || clearingAll;

  const switchSlot = async (slot: number) => {
    setSwitching(slot);
    setError(null);
    const result = await io.switchBleProfile(slot);
    if (!result.ok) setError(result.message);
    setSwitching(null);
  };

  const clearSlot = async (slot: number) => {
    setClearing(slot);
    setError(null);
    const result = await io.forgetBleProfile(slot);
    if (!result.ok) setError(result.message);
    setClearing(null);
    setArming(null);
  };

  const clearAll = async () => {
    setClearingAll(true);
    setError(null);
    const result = await io.forgetAllBleProfiles();
    if (!result.ok) setError(result.message);
    setClearingAll(false);
    setArmingAll(false);
  };

  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <SectionLabel>{term("ble.name")}</SectionLabel>
        {status && (
          <Chip tone={status.state === "Connected" ? "accent" : "neutral"}>
            <BleIcon size={11} />
            {BLE_STATE_LABEL[status.state] ?? status.state}
          </Chip>
        )}
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between">
          <div className="text-small font-medium uppercase tracking-wider text-faint">
            {term("ble.profiles")}
          </div>
          {armingAll ? (
            <span className="flex items-center gap-1.5">
              <Button
                variant="danger"
                className="px-2 py-0.5 text-small"
                disabled={busy}
                onClick={clearAll}
              >
                {clearingAll ? "Clearing…" : term("ble.confirmForgetAll")}
              </Button>
              <Button
                variant="ghost"
                className="px-2 py-0.5 text-small"
                disabled={busy}
                onClick={() => setArmingAll(false)}
              >
                Cancel
              </Button>
            </span>
          ) : (
            <button
              type="button"
              title={term("ble.forgetAllTitle")}
              disabled={busy}
              className="cursor-pointer text-small text-faint underline underline-offset-2 transition-colors duration-120 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => {
                setArming(null);
                setArmingAll(true);
              }}
            >
              {term("ble.forgetAll")}
            </button>
          )}
        </div>
        <div className="mt-1.5 flex flex-col gap-1">
          {Array.from({ length: profiles }, (_, slot) => {
            const active = status?.profile === slot;
            return (
              <div
                key={slot}
                className={cx(
                  "flex items-center gap-2.5 rounded-lg border px-3 py-1.5",
                  active ? "border-accent-deep bg-accent-dim/20" : "border-line bg-raised",
                )}
              >
                <span
                  className={cx(
                    "tnum font-mono text-body",
                    active ? "text-accent" : "text-mute",
                  )}
                >
                  {term("ble.profile")} {slot}
                </span>
                {active && <Chip tone="accent">{term("ble.active")}</Chip>}
                <div className="flex-1" />
                {!active && arming !== slot && (
                  <button
                    type="button"
                    title={term("ble.switchTitle", { slot })}
                    disabled={busy}
                    className="cursor-pointer text-small text-faint underline underline-offset-2 transition-colors duration-120 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={() => switchSlot(slot)}
                  >
                    {switching === slot ? "Switching…" : term("ble.switch")}
                  </button>
                )}
                {arming === slot ? (
                  <span className="flex items-center gap-1.5">
                    <Button
                      variant="danger"
                      className="px-2 py-0.5 text-small"
                      disabled={busy}
                      onClick={() => clearSlot(slot)}
                    >
                      {clearing === slot ? "Clearing…" : "Confirm"}
                    </Button>
                    <Button
                      variant="ghost"
                      className="px-2 py-0.5 text-small"
                      disabled={busy}
                      onClick={() => setArming(null)}
                    >
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <button
                    type="button"
                    title={term("ble.forgetTitle", { slot })}
                    disabled={busy}
                    className="cursor-pointer text-small text-faint underline underline-offset-2 transition-colors duration-120 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={() => {
                      setArmingAll(false);
                      setArming(slot);
                    }}
                  >
                    {term("ble.forget")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {halves > 0 && peripherals.length > 0 && (
        <div className="mt-3">
          <div className="text-small font-medium uppercase tracking-wider text-faint">
            {term("ble.peripherals")}
          </div>
          <div className="mt-1.5 flex flex-col divide-y divide-line-soft">
            {peripherals.map((peripheral, slot) => {
              const battery =
                peripheral && peripheral.battery !== "Unavailable"
                  ? peripheral.battery.Available
                  : null;
              return (
                <div key={slot} className="flex items-center gap-3 py-1.5">
                  <span className="text-body text-mute">{term("ble.peripheral", { n: slot + 1 })}</span>
                  <div className="flex-1" />
                  {peripheral === null ? (
                    <span className="text-small text-faint">…</span>
                  ) : (
                    <>
                      <Chip tone={peripheral.connected ? "ok" : "danger"}>
                        {peripheral.connected ? "connected" : "offline"}
                      </Chip>
                      {battery && (
                        <span className="flex items-center gap-1.5">
                          <BatteryGlyph
                            level={battery.level ?? null}
                            charging={battery.charge_state === "Charging"}
                            size={20}
                          />
                          <span className="tnum text-body text-mute">
                            {battery.level != null ? `${battery.level}%` : "—"}
                          </span>
                        </span>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {error && <div className="mt-2 text-body text-danger">Not changed: {error}</div>}
    </Panel>
  );
}

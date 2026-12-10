// A rule's connection condition: the transport, the Bluetooth state, profile
// and bond, and USB. Every named field must hold, so they compose as a
// conjunction; an empty condition is no condition.

import type { BleState, LightingActiveTransport, LightingConnectionCondition } from "../../../model/lighting-types";
import type { Rule } from "../../../model/lighting/rules";
import { useTerms } from "../../terms";
import { Condition, OptionalSelect, SELECT, SlotField } from "./fields";

const TRANSPORTS: LightingActiveTransport[] = ["Usb", "Ble", "NoneActive"];
const BLE_STATES: BleState[] = ["Advertising", "Connected", "Inactive"];
const EMPTY_CONNECTION: LightingConnectionCondition = {
  transport: undefined,
  profile: undefined,
  ble_state: undefined,
  bonded: undefined,
  usb_connected: undefined,
};

export function ConnectionCondition({ rule, edit }: { rule: Rule; edit: (next: Rule) => void }) {
  const term = useTerms();
  const connection = rule.connection;
  const set = (next: LightingConnectionCondition) => {
    // Matching every connection state is the same as naming none: collapse it so the rule reads honestly.
    const empty =
      next.transport === undefined &&
      next.profile === undefined &&
      next.ble_state === undefined &&
      next.bonded === undefined &&
      next.usb_connected === undefined;
    edit({ ...rule, connection: empty ? undefined : next });
  };

  return (
    <Condition label={term("device.connection")} on={connection !== undefined} onToggle={(on) => edit({ ...rule, connection: on ? { ...EMPTY_CONNECTION } : undefined })}>
      {connection && (
        <div className="flex flex-col gap-1.5 pl-2">
          <OptionalSelect
            label={term("device.transport")}
            value={connection.transport}
            options={TRANSPORTS}
            render={(transport) => (transport === "NoneActive" ? "none active" : transport === "Ble" ? term("ble.name").toLowerCase() : transport.toLowerCase())}
            onChange={(transport) => set({ ...connection, transport })}
          />
          <OptionalSelect
            label={term("rules.bleState")}
            value={connection.ble_state}
            options={BLE_STATES}
            render={(state) => state.toLowerCase()}
            onChange={(ble_state) => set({ ...connection, ble_state })}
          />
          <SlotField label={term("ble.profile")} value={connection.profile} onChange={(profile) => set({ ...connection, profile })} />
          <label className="flex items-center justify-between gap-3 text-body text-mute">
            USB
            <select
              value={connection.usb_connected === undefined ? "any" : connection.usb_connected ? "connected" : "disconnected"}
              onChange={(e) => set({ ...connection, usb_connected: e.target.value === "any" ? undefined : e.target.value === "connected" })}
              className={SELECT}
            >
              <option value="any">any</option>
              <option value="connected">connected</option>
              <option value="disconnected">disconnected</option>
            </select>
          </label>
          <div className="flex flex-col gap-1.5">
            <label className="flex cursor-pointer items-center justify-between text-body text-mute">
              {term("rules.bondedSlot")}
              <input
                type="checkbox"
                checked={connection.bonded !== undefined}
                onChange={(e) => set({ ...connection, bonded: e.target.checked ? { slot: 0, bonded: true } : undefined })}
                className="accent-(--color-accent)"
              />
            </label>
            {connection.bonded && (
              <div className="flex items-center gap-1.5">
                <SlotField
                  label="Slot"
                  value={connection.bonded.slot}
                  onChange={(slot) => set({ ...connection, bonded: { ...connection.bonded!, slot: slot ?? 0 } })}
                />
                <select
                  value={connection.bonded.bonded ? "bonded" : "unbonded"}
                  onChange={(e) => set({ ...connection, bonded: { ...connection.bonded!, bonded: e.target.value === "bonded" } })}
                  className={SELECT}
                >
                  <option value="bonded">bonded</option>
                  <option value="unbonded">unbonded</option>
                </select>
              </div>
            )}
          </div>
          <p className="text-caption leading-relaxed text-faint">
            The keyboard does not report which slots hold a bond, so a bonded rule previews as unlit here even when it lights on the board.
          </p>
        </div>
      )}
    </Condition>
  );
}

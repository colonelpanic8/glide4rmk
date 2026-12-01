// Device mode: identity, capabilities, status, BLE, matrix tester — and the
// danger zone. Each card is its own file; this one is the page.

import { KeyboardCanvas } from "../KeyboardCanvas";
import { useDevice, useWorkbench } from "../state";
import { useCapability, useOffer } from "../use-capabilities";
import { Chip, Panel, Row, SectionLabel } from "../kit";
import { BatteryGlyph } from "../icons";
import { KIND_LABEL } from "../session-labels";
import { LockIndicators } from "../live/LockIndicators";
import { AutoSwitchToggle } from "./AutoSwitchToggle";
import { BleCard } from "./BleCard";
import { selectedBle } from "../../model/device-state";
import { BuildCard } from "./BuildCard";
import { DangerZone } from "./DangerZone";
import { DiagnosticsCard } from "./DiagnosticsCard";
import { FirmwareUpdateCard } from "./FirmwareUpdateCard";
import { MatrixTester } from "./MatrixTester";
import { SplitLatencyCard } from "./SplitLatencyCard";
import { useTerms } from "../terms";

const CONNECTION_LABEL: Record<string, string> = {
  Usb: "USB",
  Ble: "BLE",
};

function hex4(n: number): string {
  return `0x${n.toString(16).padStart(4, "0")}`;
}

export function DeviceMode() {
  const { bundle } = useWorkbench();
  const term = useTerms();
  const device = useDevice();
  const { info, caps, protocol, build, lightingCaps } = bundle;
  const bluetooth = useCapability("bluetooth");
  const combos = useCapability("combos");
  const macros = useCapability("behaviors.macros");
  const lighting = useCapability("lighting.state");
  const split = useCapability("split");
  const storage = useCapability("storage");
  const bulk = useCapability("transfer.bulk");
  const splitLatency = useOffer("device.splitLatency");
  // Bluetooth profiles and Follow the cable: settings of a keyboard with a radio, not of a file.
  const radio = useOffer("device.bluetooth").offered && (bluetooth?.slots ?? 0) > 0;
  const firmwareUpdate = useOffer("device.firmwareUpdate");
  const battery = device.battery !== "Unavailable" ? device.battery.Available : null;
  const conn = device.connection;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 pb-8">
        {/* the board as identity */}
        <div className="canvas-well rounded-2xl border border-line-soft px-8 py-5">
          <KeyboardCanvas
            model={bundle.model}
            interactive={false}
            className="mx-auto max-h-56 w-full"
            decorFor={(key) => ({
              glyph: key.label ? { text: key.label, dim: true } : undefined,
            })}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Panel className="p-4">
            <SectionLabel>Identity</SectionLabel>
            <div className="mt-2 flex flex-col divide-y divide-line-soft">
              <Row label="Product">{info.product_name}</Row>
              <Row label="Manufacturer">{info.manufacturer}</Row>
              <Row label="Serial" mono>
                {info.serial_number || "—"}
              </Row>
              <Row label="Vendor / product id" mono>
                {hex4(info.vendor_id)} · {hex4(info.product_id)}
              </Row>
              <Row label="RMK firmware" mono>
                v{info.rmk_version.major}.{info.rmk_version.minor}.{info.rmk_version.patch}
              </Row>
              <Row label="Rynk protocol" mono>
                v{protocol.major}.{protocol.minor}
              </Row>
            </div>
          </Panel>

          <BuildCard build={build} />

          {firmwareUpdate.offered && <FirmwareUpdateCard />}

          <Panel className="p-4">
            <SectionLabel>Capabilities</SectionLabel>
            <div className="mt-2 flex flex-col divide-y divide-line-soft">
              <Row label="Matrix">
                {caps.num_rows} × {caps.num_cols}
              </Row>
              <Row label="Layers">{caps.num_layers}</Row>
              <Row label="Encoders">{caps.num_encoders}</Row>
              {combos && <Row label={term("section.combos")}>{combos.slots}</Row>}
              {macros && <Row label="Macro space">{macros.bytes ?? 0} B</Row>}
              {lighting && lightingCaps && <Row label="LEDs">{lightingCaps.led_count}</Row>}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {storage && <Chip>storage</Chip>}
              {lighting && <Chip>lighting</Chip>}
              {split && <Chip>split · {split.slots}p</Chip>}
              {bluetooth && <Chip>BLE · {bluetooth.slots} profiles</Chip>}
              {bulk && <Chip>bulk transfer</Chip>}
            </div>
          </Panel>

          <Panel className="p-4">
            <SectionLabel>Battery</SectionLabel>
            {battery ? (
              <div className="mt-3 flex items-center gap-4">
                <BatteryGlyph
                  level={battery.level ?? null}
                  charging={battery.charge_state === "Charging"}
                  size={34}
                />
                <div>
                  <div className="tnum text-heading font-semibold text-ink">
                    {battery.level != null ? `${battery.level}%` : "—"}
                  </div>
                  <div className="text-body text-mute">
                    {battery.charge_state}
                    {split ? " · central half" : ""}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3 text-body text-faint">
                Battery status is unavailable on this connection — likely a wired device.
              </div>
            )}
          </Panel>

          <Panel className="p-4">
            <div className="flex items-center justify-between">
              <SectionLabel>Connection</SectionLabel>
              <LockIndicators />
            </div>
            <div className="mt-2 flex flex-col divide-y divide-line-soft">
              <Row label="Session">{bundle.session.label}</Row>
              <Row label="Transport">{KIND_LABEL[bundle.session.kind] ?? bundle.session.kind}</Row>
              {conn ? (
                <>
                  <Row label="USB">{conn.usb}</Row>
                  {radio && (
                    <Row label="BLE">
                      {selectedBle(conn).state} · profile {conn.selected}
                    </Row>
                  )}
                  <Row label="Preferred">{CONNECTION_LABEL[conn.preferred] ?? conn.preferred}</Row>
                </>
              ) : (
                <Row label="Status">unknown</Row>
              )}
              {radio && <AutoSwitchToggle />}
            </div>
          </Panel>
        </div>

        {radio && <BleCard />}

        {splitLatency.offered && <SplitLatencyCard />}

        <MatrixTester />

        <DiagnosticsCard />

        <DangerZone />
      </div>
    </div>
  );
}

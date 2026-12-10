// Live mode: a read-only observatory. It never writes to the session — it
// renders what the device should currently be showing (composited lighting +
// effective key bindings) from the last-known state, and a layer-stack view
// backed by the firmware's complete active-layer snapshot.

import { useEffect, useMemo } from "react";
import type { ModifierCombination } from "../../model/action-types";
import { describeMaintenanceMode, describeSplitTransport } from "../../model/device-state";
import type { KeyView } from "../../model/keyboard";
import { BoardWell, KeyboardCanvas } from "../KeyboardCanvas";
import type { KeyDecor } from "../KeyboardCanvas";
import { useDevice, useWorkbench } from "../state";
import { useCapabilities } from "../use-capabilities";
import { cssEmissiveRgb, hsvToRgb } from "../../model/lighting/color";
import { InspectorShell, Panel, Row, SectionLabel, cx } from "../kit";
import { KIND_LABEL } from "../session-labels";
import { compositeScenes, effectiveAction } from "../../model/lighting/compositor";
import { keyActionHoldsShift, liveKeyActionGlyph, reportedShiftState } from "./characters";
import { LockIndicators } from "./LockIndicators";
import { useMatrixPoll } from "../matrix-poll";
import { layersInMask } from "../../model/lighting/wake-layers";
import { effectAnim, effectColor } from "../lighting/decor";
import { useTextContext } from "../useKeyText";
import { layerRef } from "../labels";
import { useTerms } from "../terms";
import { extensionOf, lightingStateOf, outputModeOf, scenePolicyOf } from "../../model/wanted";

/** Wire HSV (0–255 each) → CSS color. */
function wireHsvCss(hue: number, saturation: number, value: number): string {
  return cssEmissiveRgb(
    hsvToRgb({ h: (hue / 255) * 360, s: saturation / 255, v: value / 255 }),
  );
}

const MODIFIER_LABELS: Array<[keyof ModifierCombination, string]> = [
  ["left_ctrl", "L Ctrl"],
  ["left_shift", "L Shift"],
  ["left_alt", "L Alt"],
  ["left_gui", "L GUI"],
  ["right_ctrl", "R Ctrl"],
  ["right_shift", "R Shift"],
  ["right_alt", "R Alt"],
  ["right_gui", "R GUI"],
];

function ModifierRow() {
  const device = useDevice();
  if (!device.modifierState) return null;
  const active = MODIFIER_LABELS.filter(([key]) => device.modifierState?.[key]);
  return (
    <Row label="Resolved modifiers">
      <span className="flex flex-wrap justify-end gap-1">
        {active.length === 0
          ? "none"
          : active.map(([, label]) => (
              <span
                key={label}
                className="rounded-full border border-accent-deep/60 bg-accent-dim/30 px-2 py-0.5 text-caption text-accent"
              >
                {label}
              </span>
            ))}
      </span>
    </Row>
  );
}

/** Every layer's authoritative active/default status, ordered by index. */
function LayerStack() {
  const { bundle, state } = useWorkbench();
  const device = useDevice();
  const numLayers = bundle.caps.num_layers;
  const activeLayers = new Set(device.activeLayers);

  const litLayers = useMemo(() => {
    const set = new Set<number>();
    for (const cell of state.compiledScenes) set.add(cell.layer);
    for (const cell of state.base.scenes) set.add(cell.layer);
    return set;
  }, [state.compiledScenes, state.base.scenes]);

  const rows = Array.from({ length: numLayers }, (_, i) => numLayers - 1 - i);

  return (
    <Panel className="p-4">
      <SectionLabel>Layer stack</SectionLabel>
      <div className="mt-2.5 flex flex-col gap-1">
        {rows.map((i) => {
          const active = activeLayers.has(i);
          const isDefault = i === state.want.defaultLayer;
          const known = device.layerStateComplete || active || isDefault;

          let note: string;
          let title: string | undefined;
          if (active && isDefault) {
            note = "active · default";
            title = "Active and configured as the default layer.";
          } else if (active) {
            note = "active";
            title = "Active and participating in key and lighting resolution.";
          } else if (known) {
            note = "inactive";
            title = "Reported inactive by the firmware.";
          } else {
            note = "unknown";
            title = "Legacy firmware did not report the complete active-layer bitmap.";
          }

          const tone = active
            ? "border-accent bg-accent-dim/30 text-accent"
            : known
              ? "border-line bg-raised text-mute"
              : "border-dashed border-line text-faint";

          return (
            <div
              key={i}
              title={title}
              className={cx(
                "flex items-center gap-2 rounded-lg border px-3 py-1.5 transition-colors duration-120",
                tone,
              )}
            >
              <span className="tnum font-mono text-body">L{i}</span>
              {litLayers.has(i) && (
                <span
                  title="Has compiled or stored scene lighting"
                  className="size-1.5 rounded-full bg-accent/70"
                />
              )}
              <div className="flex-1" />
              <span className="text-caption uppercase tracking-wide">{note}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-2.5 text-caption leading-relaxed text-faint">
        Precedence is by layer index — highest active layer wins; activation order never matters.
        Transparent keys fall through the remaining active layers.
      </p>
    </Panel>
  );
}

export function LiveMode() {
  const { bundle, state, io } = useWorkbench();
  const term = useTerms();
  const device = useDevice();
  const text = useTextContext();
  const layerNames = text.names;
  const capabilities = useCapabilities();
  const cols = bundle.caps.num_cols;
  useEffect(() => {
    void io.refreshDeviceState();
  }, [io]);
  // Only a firmware that cannot report resolved modifiers needs the matrix
  // fallback; on everything else the poll stays off.
  const pressedIndices = useMatrixPoll(device.modifierState === null);
  const lighting = lightingStateOf(state);
  const outputMode = outputModeOf(state);
  const extension = extensionOf(state);
  const outputOn = outputMode?.effective_enabled ?? lighting?.output_enabled ?? false;
  const wakeLayers = outputMode ? layersInMask(outputMode.wake_layers, bundle.caps.num_layers) : [];
  const bg = lighting?.background;
  const bgOn = outputOn && (bg?.enabled ?? false);
  const extensionActive = capabilities.has("lighting.extension");
  const bgColor = bg && bgOn && !extensionActive
    ? wireHsvCss(bg.hue, bg.saturation, bg.value)
    : null;

  const shiftActive = useMemo(
    () => {
      const reported = reportedShiftState(device.modifierState);
      if (reported !== null) return reported;
      return pressedIndices.some((index) =>
        keyActionHoldsShift(
          effectiveAction(state.want.layers, device.activeLayers, state.want.defaultLayer, index),
        ),
      );
    },
    [pressedIndices, device.activeLayers, state.want.defaultLayer, state.want.layers, device.modifierState],
  );

  const scenePolicy = scenePolicyOf(state);
  const lit = useMemo(
    () =>
      compositeScenes(
        state.compiledScenes,
        state.base.scenes,
        state.applied,
        device.activeLayers,
        state.want.defaultLayer,
        state.compiledScenePolicy,
        scenePolicy,
        state.conditionalScenes,
        new Map([[0, device.battery], [1, device.peripheralBattery]]),
        outputMode,
        {
          rules: state.base.runtimeConditionalScenes,
          connection: device.connection,
          indicators: device.ledIndicator,
          effectsEnabled: extension ? extension.state.value !== 0 : null,
          maintenanceMode: device.maintenanceMode,
          splitTransport: device.splitTransport,
        },
      ),
    [
      state.compiledScenes,
      state.base.scenes,
      state.applied,
      device.activeLayers,
      state.want.defaultLayer,
      state.compiledScenePolicy,
      scenePolicy,
      state.conditionalScenes,
      device.battery,
      device.peripheralBattery,
      outputMode,
      state.base.runtimeConditionalScenes,
      device.connection,
      device.ledIndicator,
      device.maintenanceMode,
      device.splitTransport,
      extension,
    ],
  );

  const bindingGlyph = (key: KeyView): KeyDecor["glyph"] => {
    const action = effectiveAction(
      state.want.layers,
      device.activeLayers,
      state.want.defaultLayer,
      key.row * cols + key.col,
    );
    const glyph = liveKeyActionGlyph(action, shiftActive, text);
    if (!glyph.text && key.label) return { text: key.label, dim: true };
    return glyph.text ? { ...glyph, dim: true } : undefined;
  };

  const decorFor = (key: KeyView): KeyDecor => {
    if (key.ledId === undefined) {
      return { glyph: bindingGlyph(key), disabled: true };
    }
    const cell = outputOn ? lit.get(key.ledId) : undefined;
    return {
      fill: cell ? effectColor(cell.effect) : undefined,
      backgroundFill: bgColor ?? undefined,
      fillAnim: cell ? effectAnim(cell.effect) : undefined,
      glyph: bindingGlyph(key),
    };
  };

  const activeLabel = [...new Set([state.want.defaultLayer, ...device.activeLayers])]
    .sort((a, b) => a - b)
    .join(" | ");

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3 max-lg:min-h-[380px]">
        <div className="flex items-center gap-3 px-1">
          <SectionLabel>{term("section.live")}</SectionLabel>
          <span
            className="animate-pop"
            title={`Active layers: ${activeLabel}. Default layer: ${state.want.defaultLayer}.`}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-deep/60 bg-accent-dim/30 px-2 py-0.5 text-caption font-medium text-accent">
              <span className="size-1.5 rounded-full bg-accent" />
              {activeLabel}
            </span>
          </span>
          <div className="flex-1" />
          <span className="text-small text-faint">computed from last-known state</span>
        </div>
        <BoardWell model={bundle.model}>
          {bgColor && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-2xl"
              style={{ background: bgColor, opacity: 0.14 }}
            />
          )}
          <KeyboardCanvas
            model={bundle.model}
            interactive={false}
            className="relative h-full w-full"
            decorFor={decorFor}
          />
        </BoardWell>
        <div className="px-1 text-small leading-relaxed text-faint">
          {outputOn ? (
            <>
              Composited preview: scene lighting and the overlay over each key's effective binding.
              {bgOn && !extensionActive && " The firmware background fills keys without a higher-priority source."}
              {extensionActive &&
                " The animated extension runs on the device; its selected effect is reported below, while its moving frames are not available over the protocol."}
            </>
          ) : (
            "Lighting output is off — the device is dark. Key labels show each key's effective binding."
          )}
        </div>
      </div>

      <InspectorShell>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <LayerStack />

          <Panel className="p-4">
            <div className="flex items-center justify-between">
              <SectionLabel>Lighting output</SectionLabel>
              <span
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-caption font-medium",
                  outputOn ? "border-ok/50 text-ok" : "border-line text-faint",
                )}
              >
                <span className={cx("size-1.5 rounded-full", outputOn ? "bg-ok" : "bg-line-strong")} />
                {outputOn ? "on" : "off"}
              </span>
            </div>
            {lighting ? (
              <div className="mt-2 flex flex-col divide-y divide-line-soft">
                <Row label="Brightness">{lighting.output_brightness}</Row>
                <Row label="Background">
                  {bg?.enabled ? (
                    <span className="flex items-center gap-2">
                      <span
                        className="size-3 rounded-full border border-line"
                        style={{ background: wireHsvCss(bg.hue, bg.saturation, bg.value) }}
                      />
                      {bg.mode}
                    </span>
                  ) : (
                    "off"
                  )}
                </Row>
                <Row label="Compositing">
                  <span className="text-right">
                    {state.compiledScenePolicy && (
                      <span className="block">
                        Firmware: {state.compiledScenePolicy === "ActiveStack" ? "stack" : "effective"}
                      </span>
                    )}
                    {scenePolicyOf(state) && (
                      <span className="block">
                        Overrides: {scenePolicyOf(state) === "ActiveStack" ? "stack" : "effective"}
                      </span>
                    )}
                    {!state.compiledScenePolicy && !scenePolicyOf(state) && "—"}
                  </span>
                </Row>
                {state.lightingOutputMode && (
                  <>
                    <Row label="Output policy">{state.lightingOutputMode.mode}</Row>
                    <Row label="Power scope">{state.lightingOutputMode.powered_only_scope}</Row>
                    <Row label="Power input">
                      {state.lightingOutputMode.powered ? "USB powered" : "battery"}
                    </Row>
                    <Row label="Wake layers">
                      {wakeLayers.length === 0
                        ? "—"
                        : `${wakeLayers.map((layer) => layerRef(layerNames, layer, `L${layer}`)).join(", ")}${state.lightingOutputMode.wake_active ? " · active" : ""}`}
                    </Row>
                  </>
                )}
                {state.conditionalScenes.length > 0 && (
                  <Row label="Conditional cells">{state.conditionalScenes.length}</Row>
                )}
                {(state.lightingControls.output_toggle_user_action !== undefined ||
                  state.lightingOutputMode?.cycle_user_action !== undefined) && (
                  <Row label="Board controls">
                    <span className="text-right">
                      {state.lightingControls.output_toggle_user_action !== undefined && (
                        <span className="block">
                          Toggle · U{state.lightingControls.output_toggle_user_action}
                        </span>
                      )}
                      {state.lightingOutputMode?.cycle_user_action !== undefined && (
                        <span className="block">
                          Policy · U{state.lightingOutputMode.cycle_user_action}
                        </span>
                      )}
                    </span>
                  </Row>
                )}
                {extension && (
                  <>
                    <Row label="Extension effect">
                      {bundle.extensionEffectNames[extension.state.effect] ??
                        `#${extension.state.effect}`}
                    </Row>
                    <Row label="Extension palette">
                      {bundle.extensionPaletteNames[extension.state.palette] ??
                        `#${extension.state.palette}`}
                    </Row>
                    <Row label="Extension value / speed">
                      {extension.state.value} / {extension.state.speed}
                    </Row>
                  </>
                )}
              </div>
            ) : (
              <div className="mt-2 text-body text-faint">Lighting state unavailable.</div>
            )}
          </Panel>

          <Panel className="p-4">
            <div className="flex items-center justify-between">
              <SectionLabel>{term("area.device")}</SectionLabel>
              <LockIndicators title="Host lock indicators, live from the device" />
            </div>
            <div className="mt-2 flex flex-col divide-y divide-line-soft">
              <Row label="Product">{bundle.info.product_name}</Row>
              <Row label="Serial" mono>
                {bundle.info.serial_number || "—"}
              </Row>
              <Row label="Transport">{KIND_LABEL[bundle.session.kind] ?? bundle.session.kind}</Row>
              {device.connection && <Row label="Preferred">{device.connection.preferred}</Row>}
              {device.maintenanceMode && (
                <Row label="Maintenance">{describeMaintenanceMode(device.maintenanceMode)}</Row>
              )}
              {describeSplitTransport(device.splitTransport) && (
                <Row label="Split link">{describeSplitTransport(device.splitTransport)}</Row>
              )}
              <ModifierRow />
            </div>
          </Panel>
        </div>
      </InspectorShell>
    </>
  );
}

// The VIA-style background under every key's own light (mode, HSV, speed);
// the Lights switch and brightness are the RGB Overview's (LightsPanel). Staged here and
// applied with io.setLightingState: Apply writes to the keyboard at once, or
// to the draft, as Settings' "RGB Apply" says (ADR 0019). Nothing is written
// while you drag. In Layout properties' RGB Effects tab, under the effects.

import { useApplyLabel } from "../draft/useApplyLabel";
import { useMemo } from "react";
import type { LightingBackgroundMode } from "../../model/lighting-types";
import { useBusy, useWorkbench } from "../state";
import { useDeviceDraft } from "../device-draft";
import { wireHsvCss } from "./decor";
import { ApplyBar, Segmented, cx } from "../kit";
import { useTerms } from "../terms";
import { lightingStateOf } from "../../model/wanted";

const MODES: LightingBackgroundMode[] = ["Solid", "Breathe"];

export function Slider({
  label,
  value,
  onChange,
  disabled,
  track,
  min = 0,
  max = 255,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  /** Optional CSS gradient for the track. */
  track?: string;
  /** Range bounds; wire values are 0–255 unless the device says otherwise. */
  min?: number;
  max?: number;
}) {
  return (
    <label
      className={cx(
        "flex items-center gap-2.5 text-body text-mute",
        disabled && "opacity-40",
      )}
    >
      <span className="w-14 shrink-0">{label}</span>
      <span className="relative flex min-w-0 flex-1 items-center">
        {track && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full border border-line"
            style={{ background: track }}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className={cx("relative w-full accent-(--color-accent)", track && "opacity-90")}
        />
      </span>
      <span className="tnum w-8 shrink-0 text-right text-small text-faint">{value}</span>
    </label>
  );
}

export function BackgroundPanel() {
  const { state, io } = useWorkbench();
  const term = useTerms();
  const applyLabel = useApplyLabel("controls");
  const busy = useBusy();
  const device = lightingStateOf(state);

  const mutable = useMemo(
    () =>
      device === null
        ? null
        : {
            output_enabled: device.output_enabled,
            output_brightness: device.output_brightness,
            background: { ...device.background },
          },
    [device],
  );
  const { draft, setDraft, dirty, reset } = useDeviceDraft(mutable);

  if (!device || !draft) return null;

  const bg = draft.background;
  const setBg = (patch: Partial<typeof bg>) =>
    setDraft({ ...draft, background: { ...bg, ...patch } });

  return (
    <div className="flex flex-col gap-2">
        <label className="flex cursor-pointer items-center justify-between text-body text-mute">
          <span className="flex items-center gap-2">
            {term("rgb.background")}
            <span
              className="size-3 rounded-full border border-line"
              style={{
                background: bg.enabled
                  ? wireHsvCss(bg.hue, bg.saturation, bg.value)
                  : "transparent",
              }}
            />
          </span>
          <input
            type="checkbox"
            checked={bg.enabled}
            onChange={(e) => setBg({ enabled: e.target.checked })}
            className="accent-(--color-accent)"
          />
        </label>

        {bg.enabled && (
          <>
            <Segmented
              size="sm"
              items={MODES.map((mode) => ({ value: mode, label: mode }))}
              value={bg.mode}
              onChange={(mode) => setBg({ mode })}
            />
            <Slider
              label="Hue"
              value={bg.hue}
              onChange={(hue) => setBg({ hue })}
              track="linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
            />
            <Slider
              label="Saturation"
              value={bg.saturation}
              onChange={(saturation) => setBg({ saturation })}
              track={`linear-gradient(to right, white, ${wireHsvCss(bg.hue, 255, 255)})`}
            />
            <Slider
              label={term("rgb.bgValue")}
              value={bg.value}
              onChange={(value) => setBg({ value })}
              track={`linear-gradient(to right, black, ${wireHsvCss(bg.hue, bg.saturation, 255)})`}
            />
            {bg.mode !== "Solid" && (
              <Slider label="Speed" value={bg.speed} onChange={(speed) => setBg({ speed })} />
            )}
          </>
        )}

        {dirty && (
          <ApplyBar
            className="pt-1"
            compact
            apply={{
              label: applyLabel,
              disabled: busy.lightingBusy,
              onClick: () => io.setLightingState(JSON.parse(JSON.stringify(draft))),
            }}
            discard={{ label: term("lighting.revert"), onClick: reset }}
          />
        )}
    </div>
  );
}

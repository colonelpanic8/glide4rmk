// Layout properties' RGB Studio tab (ADR 0050): an effect from moosylog's RGB
// Studio, pasted from its code editor, its settings as controls, shown moving
// on this board, then run on the keyboard or put on a layer (StudioOutput).
// The preview shows what the keyboard will draw, or the effect as Studio does.

import { useState } from "react";
import type { StudioControl } from "../../model/lighting/studio";
import { Button, ErrorBanner, Segmented } from "../kit";
import { StudioBoard, type StudioShow } from "../lighting/StudioBoard";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { StudioOutput } from "./StudioOutput";
import { useStudio } from "./useStudio";

const STUDIO_URL = "https://moosylog.github.io/rgb_studio/";

function ControlField({ name, control, value, onChange }: {
  name: string;
  control: StudioControl;
  value: number | string;
  onChange: (value: number | string) => void;
}) {
  return (
    <label className="flex items-center gap-2.5 text-body text-mute">
      <span className="w-24 shrink-0 truncate" title={name}>{name}</span>
      {control.type === "slider" && (
        <>
          <input
            type="range"
            min={control.min}
            max={control.max}
            step={control.step}
            value={Number(value)}
            onChange={(e) => onChange(Number(e.target.value))}
            className="min-w-0 flex-1 accent-(--color-accent)"
          />
          <span className="tnum w-10 shrink-0 text-right text-small text-faint">{Number(value)}</span>
        </>
      )}
      {control.type === "color" && (
        <input
          type="color"
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-12 cursor-pointer rounded border border-line bg-well"
        />
      )}
      {control.type === "select" && (
        <select
          value={String(value)}
          onChange={(e) => {
            const picked = Object.values(control.options).find((option) => String(option) === e.target.value);
            if (picked !== undefined) onChange(picked);
          }}
          className="rounded-lg border border-line bg-well px-2 py-1 text-body text-ink"
        >
          {Object.entries(control.options).map(([label, option]) => (
            <option key={label} value={String(option)}>
              {label}
            </option>
          ))}
        </select>
      )}
    </label>
  );
}

export function StudioSection() {
  const { bundle } = useWorkbench();
  const term = useTerms();
  const studio = useStudio();
  const [view, setView] = useState<"studio" | "keyboard">("keyboard");
  const show: StudioShow | null =
    view === "studio"
      ? studio.sample && { kind: "frames", frames: studio.sample, frameMs: studio.sampleMs }
      : studio.mode === "program"
        ? studio.programFrames && { kind: "frames", frames: studio.programFrames, frameMs: studio.sampleMs * 2 }
        : studio.lights && { kind: "lights", lights: studio.lights.cells };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-body font-semibold text-ink">{studio.effect?.label ?? term("rgb.effect")}</span>
          <div className="flex shrink-0 items-center gap-1">
            <a href={STUDIO_URL} target="_blank" rel="noreferrer" className="px-1.5 text-small text-accent hover:underline">
              Open RGB Studio
            </a>
            <Button variant="ghost" className="px-1.5 py-0 text-small" onClick={studio.reset}>
              Start over
            </Button>
          </div>
        </div>
        <textarea
          value={studio.source}
          onChange={(e) => studio.setSource(e.target.value)}
          spellCheck={false}
          rows={8}
          aria-label="Effect code"
          placeholder="Paste an ambient effect from RGB Studio's code editor"
          className="w-full resize-y rounded-lg border border-line bg-well p-2 font-mono text-small text-ink"
        />
        {studio.problem && <ErrorBanner message={studio.problem} />}
      </div>

      {studio.effect && Object.keys(studio.effect.controls).length > 0 && (
        <div className="flex flex-col gap-2">
          {Object.entries(studio.effect.controls).map(([name, control]) => (
            <ControlField
              key={name}
              name={name}
              control={control}
              value={studio.params[name] ?? control.value}
              onChange={(value) => studio.setParam(name, value)}
            />
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Segmented
          size="sm"
          layout="fit"
          items={[
            { value: "keyboard", label: "On the keyboard" },
            { value: "studio", label: "In Studio" },
          ]}
          value={view}
          onChange={setView}
        />
        <div className="h-44 rounded-xl border border-line-soft bg-well p-2">
          <StudioBoard model={bundle.model} keys={studio.keys} show={show} />
        </div>
      </div>

      {studio.effect && (studio.canRun || studio.canPut) && <StudioOutput studio={studio} />}
    </div>
  );
}

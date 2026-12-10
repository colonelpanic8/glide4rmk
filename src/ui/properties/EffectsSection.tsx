// Layout properties' RGB Effects tab (ADR 0016, 0068): the firmware's effects
// across the keyboard, and the background under every key's light. One big
// Effects switch (the Lights switch is the RGB Overview's), then the effect
// (and the effect on top, with None, where the firmware has a second slot)
// picked from a gallery of cards, then palette, brightness, speed and the
// picked effects' own settings, applied in one go; when the effect is the one
// RGB Studio's Run loaded, a line says so. Below, the background, applied on
// its own (BackgroundPanel).

import { useApplyLabel } from "../draft/useApplyLabel";
import { ApplyBar, Button, ErrorBanner, cx } from "../kit";
import { BackgroundPanel, Slider } from "../lighting/BackgroundPanel";
import { useCapabilities } from "../use-capabilities";
import { useWorkbench } from "../state";
import { openProperties } from "./store";
import { same } from "../../model/deep-equal";
import { PROGRAM_EFFECT } from "../../model/lighting/program-format";
import { BigSwitch } from "./BigSwitch";
import { useTerms } from "../terms";
import { EffectGallery } from "./EffectGallery";
import { useEffectsDraft } from "./useEffectsDraft";

/** The firmware's palettes as a select. */
function PaletteSelect({ names, value, onChange }: {
  names: string[];
  value: number;
  onChange: (index: number) => void;
}) {
  const term = useTerms();
  return (
    <label className="flex items-center justify-between gap-3 text-body text-mute">
      {term("rgb.palette")}
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-w-0 max-w-[60%] rounded-lg border border-line bg-well px-2 py-1 text-body text-ink"
      >
        {names.map((name, index) => (
          <option key={index} value={index}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function EffectsSection() {
  const capabilities = useCapabilities();
  const effects = capabilities.has("lighting.extension");
  const background = capabilities.has("lighting.state");
  if (!effects && !background) return null;
  return (
    <div className="flex flex-col gap-4">
      {effects && <EffectsPanel />}
      {background && (
        <div className={cx(effects && "border-t border-line-soft pt-4")} data-background>
          <BackgroundPanel />
        </div>
      )}
    </div>
  );
}

/** What RGB Studio's Run left running: the effect is Custom and a program is loaded. */
function StudioLine({ effect }: { effect: number }) {
  const { bundle, state } = useWorkbench();
  const term = useTerms();
  const program = state.want.program ?? [];
  if (program.length === 0 || bundle.extensionEffectNames[effect] !== PROGRAM_EFFECT) return null;
  const waits = !same(program, state.base.program ?? []);
  return (
    <div className="flex flex-wrap items-center gap-x-2 rounded-lg border border-line-soft bg-well px-3 py-2 text-small text-mute" data-studio-runs>
      <span className="min-w-0 flex-1">{term(waits ? "rgb.studioWaits" : "rgb.studioRuns", { bytes: program.length })}</span>
      <button type="button" onClick={() => openProperties("studio")} className="cursor-pointer font-semibold text-accent hover:underline">
        {term("rgb.openStudio")} →
      </button>
    </div>
  );
}

function EffectsPanel() {
  const fx = useEffectsDraft();
  const term = useTerms();
  const applyLabel = useApplyLabel("controls");
  const { draft, setDraft } = fx;
  if (!draft) return null;

  return (
    <div className="flex flex-col gap-4">
      <BigSwitch name="Effects" state={fx.on ? fx.effectName(draft.effect) : term("state.off")} on={fx.on} onChange={fx.setOn} />

      <fieldset disabled={!fx.on} className={cx("flex min-w-0 flex-col gap-3", !fx.on && "opacity-50")}>
        <EffectGallery label={term("rgb.effect")} names={fx.effects} value={draft.effect} onPick={(effect) => setDraft({ ...draft, effect })} />
        <StudioLine effect={draft.effect} />
        {fx.hasOverlaySlot && (
          <EffectGallery
            label={term("rgb.overlay")}
            names={fx.effects}
            value={fx.overlayDraft}
            onPick={fx.setOverlayDraft}
            empty={{ name: "None", onPick: () => fx.setOverlayDraft(undefined) }}
          />
        )}
        <div className="flex flex-col gap-2">
          {fx.palettes.length > 0 && (
            <PaletteSelect names={fx.palettes} value={draft.palette} onChange={(palette) => setDraft({ ...draft, palette })} />
          )}
          <Slider label="Bright" min={1} value={draft.value} onChange={(value) => setDraft({ ...draft, value })} />
          <Slider label="Speed" value={draft.speed} onChange={(speed) => setDraft({ ...draft, speed })} />
        </div>
        {fx.blocks.map((block) => (
          <div key={block.effect} className="flex flex-col gap-2 border-t border-line-soft pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-small font-semibold text-mute">{fx.effectName(block.effect)}</span>
              <Button
                variant="ghost"
                className="px-1.5 py-0 text-small"
                disabled={block.items.every((param, index) => block.values[index] === param.default)}
                reason="These are the firmware's defaults."
                onClick={() => fx.defaults(block)}
              >
                Defaults
              </Button>
            </div>
            {block.items.map((param, index) => (
              <Slider
                key={`${block.effect}:${index}:${param.name}`}
                label={param.name}
                min={param.min}
                max={param.max}
                value={block.values[index]}
                onChange={(value) => fx.setParam(block.effect, index, value)}
              />
            ))}
          </div>
        ))}
      </fieldset>

      {fx.error && <ErrorBanner message={fx.error} />}
      {fx.dirty && (
        <ApplyBar
          compact
          busy={fx.busy}
          apply={{ label: applyLabel, disabled: fx.busy, onClick: () => void fx.apply() }}
          discard={{ label: term("lighting.revert"), onClick: fx.revert }}
        />
      )}
    </div>
  );
}

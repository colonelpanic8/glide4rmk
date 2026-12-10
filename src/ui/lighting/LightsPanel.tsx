// The keyboard's one Lights switch and its brightness, at the top of the RGB
// Overview (ADR 0068). Staged until Apply, which writes the lighting state with
// only these changed, to the keyboard or the draft as Settings' "RGB Apply"
// says (ADR 0019); nothing is written while you drag.

import { useApplyLabel } from "../draft/useApplyLabel";
import { useMemo } from "react";
import { useBusy, useWorkbench } from "../state";
import { useDeviceDraft } from "../device-draft";
import { ApplyBar } from "../kit";
import { BigSwitch } from "../properties/BigSwitch";
import { Slider } from "./BackgroundPanel";
import { useTerms } from "../terms";
import { lightingStateOf, outputModeOf } from "../../model/wanted";

export function LightsPanel() {
  const { state, io } = useWorkbench();
  const term = useTerms();
  const applyLabel = useApplyLabel("controls");
  const busy = useBusy();
  const device = lightingStateOf(state);
  const stored = useMemo(
    () => (device === null ? null : { on: device.output_enabled, brightness: device.output_brightness }),
    [device],
  );
  const { draft, setDraft, dirty, reset } = useDeviceDraft(stored);
  if (!device || !draft) return null;

  return (
    <div className="flex flex-col gap-2">
      <BigSwitch
        name={term("rgb.lights")}
        state={draft.on ? "On" : "Off: the keyboard stays dark"}
        on={draft.on}
        onChange={(on) => setDraft({ ...draft, on })}
      />
      {!draft.on && outputModeOf(state)?.wake_layers ? (
        <p className="text-small leading-relaxed text-warn">A wake layer still turns the lights on while it is active.</p>
      ) : null}
      <Slider label={term("rgb.brightness")} value={draft.brightness} disabled={!draft.on} onChange={(brightness) => setDraft({ ...draft, brightness })} />
      {dirty && (
        <ApplyBar
          compact
          apply={{
            label: applyLabel,
            disabled: busy.lightingBusy,
            onClick: () =>
              io.setLightingState({ output_enabled: draft.on, output_brightness: draft.brightness, background: { ...device.background } }),
          }}
          discard={{ label: term("lighting.revert"), onClick: reset }}
        />
      )}
    </div>
  );
}

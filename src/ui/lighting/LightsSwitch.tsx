// The keyboard's lights on or off, on their own: RGB Effects shows it above the
// effects (RGB Lighting has it with brightness and background, BackgroundPanel).
// Staged until Apply, which writes the lighting state with only this changed;
// nothing is written while you switch.

import { useMemo } from "react";
import { useBusy, useWorkbench } from "../state";
import { useDeviceDraft } from "../device-draft";
import { ApplyBar } from "../kit";
import { BigSwitch } from "../properties/BigSwitch";
import { useTerms } from "../terms";
import { lightingStateOf, outputModeOf } from "../../model/wanted";

export function LightsSwitch() {
  const { state, io } = useWorkbench();
  const term = useTerms();
  const busy = useBusy();
  const device = lightingStateOf(state);
  const stored = useMemo(() => (device === null ? null : { on: device.output_enabled }), [device]);
  const { draft, setDraft, dirty, reset } = useDeviceDraft(stored);
  if (!device || !draft) return null;

  return (
    <div className="flex flex-col gap-2">
      <BigSwitch
        name="Lights"
        state={draft.on ? "On" : "Off: the keyboard stays dark"}
        on={draft.on}
        onChange={(on) => setDraft({ on })}
      />
      {!draft.on && outputModeOf(state)?.wake_layers ? (
        <p className="text-small leading-relaxed text-warn">A wake layer still turns the lights on while it is active.</p>
      ) : null}
      {dirty && (
        <ApplyBar
          compact
          apply={{
            label: "Apply",
            disabled: busy.lightingBusy,
            onClick: () =>
              io.setLightingState({
                output_enabled: draft.on,
                output_brightness: device.output_brightness,
                background: { ...device.background },
              }),
          }}
          discard={{ label: term("lighting.revert"), onClick: reset }}
        />
      )}
    </div>
  );
}

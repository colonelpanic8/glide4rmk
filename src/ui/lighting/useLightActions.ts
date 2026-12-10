// The actions that remove a light source or turn it off, shared by the RGB
// Overview and "Why is this key lit?" (ADR 0068): each goes through io as the
// source's own tab writes it, and its message says what went and where it went
// (the draft, the keyboard or the layout), consequence first.

import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { showToast } from "../messages/store";
import type { IoWriteResult } from "../../workbench";
import { rememberEffectsOn } from "../properties/useEffectsDraft";
import { extensionLayersOf, extensionOf, lightingStateOf } from "../../model/wanted";
import { useWhereItGoes, type LightingChange } from "./whereItGoes";

export function useLightActions() {
  const { bundle, state, io } = useWorkbench();
  const term = useTerms();
  const where = useWhereItGoes();

  /** The message after a change: what went and where, or why nothing changed (Guard speaks for itself). */
  const said = (result: IoWriteResult, done: "rgb.cleared" | "rgb.turnedOff", what: string, change: LightingChange) => {
    if (result.ok) showToast(term(done, { what, where: term(where(change)) }), { tone: "ok" });
    else if (!result.guarded) showToast(`Nothing changed: ${result.message}`, { tone: "danger" });
  };

  return {
    said,
    /** The effect off: a value of 0, what the firmware's RGB toggle does; the effect on top is kept. */
    turnOffEffect() {
      const extension = extensionOf(state);
      if (!extension) return;
      rememberEffectsOn(bundle.info.serial_number, extension.state.value);
      io.setExtensionState({ ...extension.state, value: 0 }, [], extensionLayersOf(state)?.overlay);
      said({ ok: true }, "rgb.turnedOff", term("rgb.effect"), "controls");
    },
    /** The background off, the lights and brightness as they are. */
    turnOffBackground() {
      const lighting = lightingStateOf(state);
      if (!lighting) return;
      io.setLightingState({
        output_enabled: lighting.output_enabled,
        output_brightness: lighting.output_brightness,
        background: { ...lighting.background, enabled: false },
      });
      said({ ok: true }, "rgb.turnedOff", term("rgb.background"), "controls");
    },
  };
}

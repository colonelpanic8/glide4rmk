// Where a lighting change goes, for the message after it: the layout file, the
// draft (until Send) or the keyboard. The lights, brightness, background and
// effects go to the keyboard at once in Draft too while Settings' "RGB Apply"
// is on (ADR 0019); layer lights and rules wait in the draft.

import { useWorkbench } from "../state";
import { PREFERENCES, usePreference } from "../preferences";
import type { TermId } from "../terms";

export type LightingChange = "controls" | "stored";

export function useWhereItGoes(): (change: LightingChange) => TermId {
  const { bundle, state } = useWorkbench();
  const realtime = usePreference(PREFERENCES.realtimeLighting);
  return (change) => {
    if (bundle.session.kind === "offline") return "rgb.inFile";
    if (change === "controls" && realtime) return "rgb.onKeyboard";
    return state.batchMode ? "rgb.inDraft" : "rgb.onKeyboard";
  };
}

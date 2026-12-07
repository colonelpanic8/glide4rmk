// The io's edits to what you want that are not operations: Paint and erase,
// the condition rules and pointing being edited, and putting the draft back or
// dropping it. They change what you want only; in Draft, Send writes them, in
// Live the draft's own send does (ADR 0010, 0022). An edit for a surface the
// keyboard lacks (lighting, rules, pointing) is refused, so a screen on a board
// without it cannot put one in the draft.

import { discardValues, keptPatch, layerLightingActions } from "./draft/changes";
import type { IoContext, IoWriteResult, WorkbenchIo } from "./io";

type DraftIo = Pick<
  WorkbenchIo,
  "paintLights" | "setLayerLights" | "setRules" | "resetRules" | "setPointing" | "resetPointing" | "discard" | "restoreDraft"
>;

const lacks = (what: string): IoWriteResult => ({ ok: false, message: `This keyboard has no ${what}` });
const done: IoWriteResult = { ok: true };

export function draftIo({ getState, dispatch, cols, features }: IoContext): DraftIo {
  return {
    paintLights(layer, paint, erase = []) {
      if (!features.scenesSupported) return lacks("layer lighting");
      if (paint.length) dispatch({ type: "paint", cells: [...paint], layer });
      if (erase.length) dispatch({ type: "erase", ledIds: [...erase], layer });
      return done;
    },
    setLayerLights(layer, cells) {
      if (!features.scenesSupported) return lacks("layer lighting");
      for (const action of layerLightingActions(getState(), layer, cells)) dispatch(action);
      return done;
    },
    setRules(cells) {
      if (!features.conditionalScenesSupported) return lacks("lighting rules");
      dispatch({ type: "conditionalDraft", cells: [...cells] });
      return done;
    },
    resetRules() {
      dispatch({ type: "conditionalDraftReset" });
    },
    setPointing(config) {
      if (!features.pointingSupported) return lacks("pointing device");
      dispatch({ type: "pointingDraftSet", config });
      return done;
    },
    resetPointing() {
      dispatch({ type: "pointingDraftReset" });
    },
    discard(group) {
      dispatch(group ? { type: "wantSet", values: discardValues(getState(), group) } : { type: "batchDiscard" });
    },
    restoreDraft(kept) {
      dispatch({ type: "draftRestore", patch: keptPatch(kept, getState().base, cols) });
    },
  };
}

// The one Undo and Redo the top bar and Ctrl/⌘ Z use (ADR 0018): the
// workbench's history, the same in Draft, Live and a file. Each says what it
// did, with the way back on the toast. A Paint stroke (beginStroke, from
// pointer down to pointer up) is one step.

import { getWording, termFor } from "../terms";
import { useCallback, useMemo, useRef } from "react";
import type { HistoryStep, WorkbenchAction, WorkbenchIo, WorkbenchState } from "../../workbench";
import { canTravel, hasPendingConfigurationWrite } from "../../workbench";
import type { WorkbenchContextValue } from "../state";
import { keyActionGlyph } from "../labels";
import { layerName, layerNamesOf } from "../layer-names";
import { showToast } from "../messages/store";
import { sameValue } from "../../model/deep-equal";
import { busyOf } from "../../model/busy-state";
import { useOs, type Os } from "../preferences";
import { layerMetadataOf } from "../../model/wanted";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What a step changed, in a few words. */
export function stepLabel(step: HistoryStep, state: WorkbenchState, os: Os): string {
  // A step that changed only what the layout keeps beside the keys.
  if (step.changes.length === 0 && step.notes) {
    return sameValue(step.notes.before.modules, step.notes.after.modules) ? "behavior names" : "the add-ons";
  }
  const kinds = new Set(step.changes.map(({ item }) => item.kind));
  const [first] = step.changes;
  if (kinds.size === 1 && first.item.kind === "key") {
    if (step.changes.length > 1) return plural(step.changes.length, "key");
    const text = keyActionGlyph(first.after as never, state.want.morse, { os, names: layerNamesOf(layerMetadataOf(state)) }).text;
    return `${text || "an empty key"} on ${layerName(layerMetadataOf(state), first.item.layer)}`;
  }
  if (kinds.size === 1 && first.item.kind === "lighting") {
    const wording = getWording();
    return step.changes.length === 1
      ? termFor("rgb.layersOn", wording, { layer: layerName(layerMetadataOf(state), first.item.layer) })
      : termFor("rgb.layers", wording);
  }
  return plural(step.changes.length, "change");
}

/** A Paint stroke starts: until the pointer is let go or the window loses it, its changes are one step. */
export function beginStroke(dispatch: (action: WorkbenchAction) => void) {
  dispatch({ type: "historyStroke", open: true });
  const ends = ["pointerup", "pointercancel", "blur"] as const;
  const end = () => {
    for (const event of ends) window.removeEventListener(event, end);
    // A moment after, so the last key's change still joins the stroke.
    setTimeout(() => dispatch({ type: "historyStroke", open: false }), 0);
  };
  for (const event of ends) window.addEventListener(event, end);
}

export function useHistory(state: WorkbenchState, io: WorkbenchIo, dispatch: (action: WorkbenchAction) => void): WorkbenchContextValue["history"] {
  // A toast's way back can run after later renders: it reads the state then.
  const latest = useRef(state);
  latest.current = state;
  const os = useOs();
  const latestOs = useRef(os);
  latestOs.current = os;

  const travel = useCallback(
    async (direction: "undo" | "redo"): Promise<void> => {
      const before = latest.current;
      const step = (direction === "undo" ? before.history.past : before.history.future).at(-1);
      if (!step) return;
      const label = stepLabel(step, before, latestOs.current);
      const result = await io.travel(direction);
      if (!result.ok) {
        if (!result.guarded) showToast(`${direction === "undo" ? "Undo" : "Redo"} did not reach the keyboard: ${result.message}`, { tone: "danger" });
        return;
      }
      const back = direction === "undo" ? "redo" : "undo";
      showToast(`${direction === "undo" ? "Undone" : "Redone"}: ${label}`, {
        action: { label: back === "undo" ? "Undo" : "Redo", run: () => void (canTravel(latest.current, back) && travel(back)) },
      });
    },
    [io],
  );

  const writing = hasPendingConfigurationWrite(state) || busyOf(state).batchBusy;
  const { past, future } = state.history;
  const metadata = layerMetadataOf(state);
  return useMemo(
    () => ({
      canUndo: canTravel(state, "undo"),
      canRedo: canTravel(state, "redo"),
      phase: writing ? ("writing" as const) : ("idle" as const),
      error: null,
      undoLabel: past.length > 0 ? stepLabel(past.at(-1)!, state, os) : null,
      redoLabel: future.length > 0 ? stepLabel(future.at(-1)!, state, os) : null,
      undo: () => travel("undo"),
      redo: () => travel("redo"),
    }),
    // Labels name layers and morse entries as they are now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [past, future, writing, metadata, state.want.morse, os, travel, dispatch],
  );
}

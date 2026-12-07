// The reducer's settings part: the pointing draft and its write. Its cases are
// the reducer's own, moved here unchanged (ADR 0017).

import type { WorkbenchAction, WorkbenchState } from "../model/workbench-state";
import { normalizePointingConfig } from "../model/pointing";
import { withBusy } from "../model/busy-state";
import { withWant } from "./draft/want";

const SETTINGS_ACTION_TYPES = [
  "pointingDraftSet",
  "pointingDraftReset",
  "pointingWriteStart",
  "pointingWriteErr",
  "pointingReloaded",
] as const;

export type SettingsAction = Extract<WorkbenchAction, { type: (typeof SETTINGS_ACTION_TYPES)[number] }>;

const SETTINGS_ACTIONS = new Set<WorkbenchAction["type"]>(SETTINGS_ACTION_TYPES);

export function isSettingsAction(act: WorkbenchAction): act is SettingsAction {
  return SETTINGS_ACTIONS.has(act.type);
}

export function reduceSettings(state: WorkbenchState, act: SettingsAction): WorkbenchState {
  switch (act.type) {
    case "pointingDraftSet":
      return withBusy(withWant(state, { ...state.want, pointing: normalizePointingConfig(act.config) }), { pointingError: null });
    case "pointingDraftReset":
      return withBusy(withWant(state, { ...state.want, pointing: state.base.pointing ? structuredClone(state.base.pointing) : null }), { pointingError: null });
    case "pointingWriteStart":
      return withBusy(state, { pointingBusy: true, pointingError: null });
    case "pointingWriteErr":
      return withBusy(state, { pointingBusy: false, pointingError: act.message });
    case "pointingReloaded": {
      const config = normalizePointingConfig(act.config);
      // The keyboard holds it: the reducer then puts it in the base too.
      return withBusy({ ...withWant(state, { ...state.want, pointing: structuredClone(config) }), pointingConfig: config }, { pointingBusy: false, pointingError: null });
    }
  }
}

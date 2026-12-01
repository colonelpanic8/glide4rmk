// The reducer's settings part: the pointing draft and its write. Its cases are
// the reducer's own, moved here unchanged (ADR 0017).

import type { WorkbenchAction, WorkbenchState } from "../model/workbench-state";
import { normalizePointingConfig } from "../model/pointing";
import { withBusy } from "../model/busy-state";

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
      return withBusy({ ...state, pointingDraft: normalizePointingConfig(act.config) }, { pointingError: null });
    case "pointingDraftReset":
      return withBusy({ ...state, pointingDraft: state.pointingConfig ? structuredClone(state.pointingConfig) : null }, { pointingError: null });
    case "pointingWriteStart":
      return withBusy(state, { pointingBusy: true, pointingError: null });
    case "pointingWriteErr":
      return withBusy(state, { pointingBusy: false, pointingError: act.message });
    case "pointingReloaded": {
      const config = normalizePointingConfig(act.config);
      return withBusy({ ...state, pointingConfig: config, pointingDraft: structuredClone(config) }, { pointingBusy: false, pointingError: null });
    }
  }
}

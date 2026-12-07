// The layout the crash screen offers to download: the open workbench as of its
// last render, with what Save needs to save it (workbench/save-file.ts). Kept by
// the workbench's document transfer after each render; it ends with the
// workbench, and the crash screen takes it the moment an error is caught,
// before the workbench's own clean-up ends it.

import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";
import type { SaveSource } from "../workbench/save-file";
import { createWorkbenchStore } from "./workbench-store";

export interface KeptLayout {
  bundle: ConnectedBundle;
  state: WorkbenchState;
  source: SaveSource;
}

export const keptForCrash = createWorkbenchStore<KeptLayout | null>(null);

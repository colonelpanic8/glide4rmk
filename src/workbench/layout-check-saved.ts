// Saved-file round-trip check for Check my layout (todo 31): runs Guard's
// saved-file check (`config/saved-check.ts`) via `renderSave` on the board's
// main format so any export/round-trip problem shows in the same list.

import { FORMAT_LABEL, type ConfigFormat } from "../config/document";
import type { SavedCheck } from "../config/saved-check";
import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";
import { renderSave, saveFormats, type SaveSource } from "./save-file";

export interface SavedLayoutCheck {
  format: ConfigFormat;
  formatLabel: string;
  check: SavedCheck;
}

/** Whether this board has a layout file format that can be round-trip checked. */
export function canCheckSavedLayout(bundle: ConnectedBundle): boolean {
  return saveFormats(bundle).length > 0 && (bundle.incompleteReads?.length ?? 0) === 0;
}

/** Renders the current wanted layout in the board's main format and runs
 *  `checkSaved` on it; returns null when the board has no file formats. */
export async function checkSavedLayout(
  bundle: ConnectedBundle,
  state: WorkbenchState,
  source: SaveSource,
): Promise<SavedLayoutCheck | null> {
  const [format] = saveFormats(bundle);
  if (!format) return null;
  const saved = await renderSave(bundle, state, format, source);
  return { format, formatLabel: FORMAT_LABEL[format], check: saved.check };
}

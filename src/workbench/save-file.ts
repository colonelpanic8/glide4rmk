// The file Save writes: the layout you want, rendered by the board's document
// tools, read back by Guard first (ADR 0036), and the name it is downloaded
// under. Save (ui/transfer-actions.ts) and the crash screen (ui/CrashScreen.tsx)
// both make it here, so a layout kept from a crash is saved as Save saves it.

import { documentAdapterFor } from "../config/adapters";
import { FORMAT_EXTENSION, type ConfigFormat } from "../config/document";
import type { SavedCheck } from "../config/saved-check";
import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";

export interface SaveFile {
  text: string;
  /** Guard's read-back of `text` (ADR 0036). */
  check: SavedCheck;
  filename: string;
}

/** What Save starts from: the layout's name, and the file it was opened from or last imported. */
export interface SaveSource {
  name: string;
  /** The file's text: it carries the layer labels the keyboard does not store. */
  previous?: string | null;
}

/** The formats this board's layout can be saved in; none without document tools. */
export function saveFormats(bundle: ConnectedBundle): readonly ConfigFormat[] {
  const tools = bundle.boardProfile?.documents;
  return tools && documentAdapterFor(tools) ? tools.formats : [];
}

/** The name a saved file of `name` gets: `my-layout-glide4rmk.toml`. */
export function saveFileName(name: string, format: ConfigFormat): string {
  const stem =
    name
      .replace(/\.(toml|json)$/i, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "keyboard";
  return `${stem}-glide4rmk.${FORMAT_EXTENSION[format]}`;
}

/** The file Save would write now, in `format`. Throws when the board has no
 *  document tools for it, or the layout cannot be rendered (an incomplete read). */
export async function renderSave(bundle: ConnectedBundle, state: WorkbenchState, format: ConfigFormat, source: SaveSource): Promise<SaveFile> {
  const tools = bundle.boardProfile?.documents;
  const adapter = documentAdapterFor(tools);
  if (!tools || !adapter || !tools.formats.includes(format)) {
    throw new Error("No compatible configuration file tools are registered for this board.");
  }
  await adapter.initialize();
  const catalog = await adapter.loadCatalog(bundle.session, state, bundle.extensionEffectNames, bundle.extensionPaletteNames);
  const { text, check } = adapter.exportChecked(state, catalog, format, source.previous ?? undefined, bundle.incompleteReads ?? [], bundle.topology);
  return { text, check, filename: saveFileName(source.name, format) };
}

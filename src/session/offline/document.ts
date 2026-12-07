// A layout file opened without a keyboard, on the board it is for: a Go60
// file as a Go60, a Glove80 file as a Glove80. Its lights are lowered against
// that board's LEDs. A file for another board opens nothing. (Importing into
// a connected keyboard is `readImport`, which converts to that keyboard.)

import { parseDocument, type ParsedConfig } from "../../config/document";
import { documentBoard } from "../../config/document-board";
import type { MoErgoBoard } from "../../model/boards/transfer";
import type { ConnectedBundle } from "../../model/workbench-state";
import type { RynkSession } from "../types";
import { newLayoutText, offlineCatalog, offlineTopology, openOfflineBoard, type OfflineBoardOptions } from "./board";

export interface OfflineDocument {
  board: MoErgoBoard;
  session: RynkSession;
  /** The file as parsed. */
  parsed: ParsedConfig;
}

/** Opens `text` on its own board. The config wasm must be initialised. */
export function openOfflineDocument(text: string, options?: OfflineBoardOptions): OfflineDocument {
  const board = documentBoard(text);
  const parsed = parseDocument(text, offlineCatalog(board), offlineTopology(board));
  return { board, session: openOfflineBoard(board, parsed.snapshot, options), parsed };
}

/** What the workbench shows as the file it edits: its name, its text and format. */
export type OfflineWorkspace = NonNullable<ConnectedBundle["workspace"]>;

/** A layout file chosen to open, or a new layout on a board: its new-layout
 *  file, opened as Open opens a file and named `untitled-<board>.toml` (ADR 0067).
 *  The document on its board, and the workspace the workbench names it by: what
 *  the start screen's Open and New run (App.tsx). The config wasm must be initialised. */
export function openOfflineLayout(
  source: { name: string; text: string } | MoErgoBoard,
): OfflineDocument & { workspace: OfflineWorkspace } {
  const file = typeof source === "string" ? { name: `untitled-${source}.toml`, text: newLayoutText(source) } : source;
  const opened = openOfflineDocument(file.text);
  return { ...opened, workspace: { name: file.name, sourceText: file.text, format: opened.parsed.format } };
}

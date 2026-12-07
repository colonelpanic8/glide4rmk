// Downloading a file Save made (workbench/save-file.ts), as Guard allows it
// (ADR 0036): a file that would not open again is never downloaded, and one
// that opens as another layout only after a yes. Save and the crash screen use it.

import { FORMAT_LABEL, type ConfigFormat } from "../config/document";
import type { SaveFile } from "../workbench/save-file";
import { savedFileWords } from "./guard/words";
import { askConfirm, showToast } from "./messages/store";

/** Downloads `file` once Guard lets it; whether it was downloaded. */
export async function downloadSaved(file: SaveFile, format: ConfigFormat): Promise<boolean> {
  if (!file.check.ok) {
    const words = savedFileWords(file.check, FORMAT_LABEL[format]);
    if ("stop" in words) {
      showToast(words.stop, { guard: true, tone: "danger" });
      return false;
    }
    if (!(await askConfirm(words.ask))) return false;
  }
  const url = URL.createObjectURL(new Blob([file.text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = file.filename;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

// A layout file's add-on modules (ADR 0028), as GLIDE and MoErgo's editor
// write them: `hardware_modules = "lh-cirque,rh-cirque"` (config/file-notes.ts
// says where each format keeps it).

import type { ConfigFormat } from "./document";
import { noteFromFile, withNote } from "./file-notes";
import { readModules, writeModules } from "../model/boards/add-ons";

/** The modules a file turns on; an empty list when it says nothing. */
export function modulesFromFile(text: string, format: ConfigFormat): string[] {
  return readModules(noteFromFile(text, format, "hardware_modules"));
}

/** The file with these modules turned on (and no line or field when none). */
export function withModules(text: string, format: ConfigFormat, modules: readonly string[]): string {
  return withNote(text, format, "hardware_modules", writeModules(modules));
}

// A layout file's marked key groups (ADR 0057): `key_groups = "letters:0.0 0.1;thumbs:3.2"`
// (config/file-notes.ts says where each format keeps it).

import type { ConfigFormat } from "./document";
import { noteFromFile, withNote } from "./file-notes";
import { readMarkedGroups, writeMarkedGroups, type MarkedKeyGroups } from "../model/boards/marked-groups";

/** The key groups a file marks; none when it says nothing. */
export function keyGroupsFromFile(text: string, format: ConfigFormat): MarkedKeyGroups {
  return readMarkedGroups(noteFromFile(text, format, "key_groups"));
}

/** The file with these key groups marked (and no line or field when none). */
export function withKeyGroups(text: string, format: ConfigFormat, marks: MarkedKeyGroups): string {
  return withNote(text, format, "key_groups", writeMarkedGroups(marks));
}

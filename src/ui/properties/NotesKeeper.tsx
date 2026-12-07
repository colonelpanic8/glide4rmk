// Keeps what a layout notes beside its keys that the keyboard does not store:
// the add-on modules it turns on (ADR 0028) and the key groups the person
// marked (ADR 0057). A layout file opened without a keyboard brings its own;
// for a connected keyboard they are kept in this browser (by serial), read when
// it connects and saved after each change, as its behavior labels are (LabelKeeper).

import { useEffect, useRef } from "react";
import type { ConfigFormat } from "../../config/document";
import { modulesFromFile } from "../../config/add-ons";
import { keyGroupsFromFile } from "../../config/key-groups";
import type { LayoutNotes } from "../../model/history";
import { readModules, writeModules } from "../../model/boards/add-ons";
import { readMarkedGroups, writeMarkedGroups } from "../../model/boards/marked-groups";
import { readSetting, SETTING_KEYS, writeSetting } from "../settings";
import { useWorkbench } from "../state";

/** One note: where a file and this browser keep it, and how it reads and writes as text. */
interface KeptNote<K extends "modules" | "keyGroups"> {
  note: K;
  setting: (serial: string) => string;
  fromFile: (text: string, format: ConfigFormat) => LayoutNotes[K];
  read: (text: string | null) => LayoutNotes[K];
  write: (value: LayoutNotes[K]) => string;
}

const MODULES: KeptNote<"modules"> = { note: "modules", setting: SETTING_KEYS.layoutModules, fromFile: modulesFromFile, read: readModules, write: writeModules };
const KEY_GROUPS: KeptNote<"keyGroups"> = {
  note: "keyGroups",
  setting: SETTING_KEYS.layoutKeyGroups,
  fromFile: keyGroupsFromFile,
  read: readMarkedGroups,
  write: writeMarkedGroups,
};

function useKeptNote<K extends "modules" | "keyGroups">({ note, setting, fromFile, read, write }: KeptNote<K>) {
  const { bundle, state, dispatch } = useWorkbench();
  const offline = bundle.session.kind === "offline";
  const key = setting(bundle.info.serial_number);
  const loaded = useRef<string | null>(null);
  /** What was just loaded, until the state has it: nothing is saved before then. */
  const arriving = useRef<string | null>(null);
  const workspace = bundle.workspace;

  useEffect(() => {
    if (loaded.current === key) return;
    loaded.current = key;
    const value = offline
      ? workspace?.sourceText ? fromFile(workspace.sourceText, workspace.format) : read(null)
      : read(readSetting(key));
    arriving.current = write(value);
    dispatch({ type: "notesLoaded", notes: { [note]: value } });
  }, [key, offline, workspace, dispatch, note, fromFile, read, write]);

  const text = write(state[note]);
  useEffect(() => {
    if (arriving.current !== null) {
      if (text === arriving.current) arriving.current = null;
      return;
    }
    if (!offline && loaded.current === key) writeSetting(key, text);
  }, [text, key, offline]);
}

export function NotesKeeper() {
  useKeptNote(MODULES);
  useKeptNote(KEY_GROUPS);
  return null;
}

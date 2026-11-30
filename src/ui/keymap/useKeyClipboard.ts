// Copy and paste of keys, on the system clipboard when the browser allows it
// and inside GLIDE4RMK otherwise. Copy takes every selected key with the
// behaviors they use; paste lands the top-left copied key on the key pasted
// on, as one change (`paste_keys`), and selects the pasted keys. The Ctrl/⌘ C
// and V shortcuts and the key quick menu run the same steps. The plan is
// `operations/clipboard.ts`, the clip's text `model/clip.ts`; this keeps the
// gestures and the system clipboard, and pastes through `io`.

import { useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";

import { useWorkbench } from "../state";
import { keyPendingId, type WorkbenchState } from "../../workbench";
import { wantOf } from "../../workbench/draft/want";
import {
  boardGrid,
  clipFits,
  clipLanding,
  copyKeys,
  pasteStillTargets,
  planClipboardAction,
  type ClipboardBoard,
} from "../../operations";
import { parseKeyClip, serializeKeyClip } from "../../model/clip";
import { selectionWith } from "../../model/key-selection";
import { keyClipboardShortcut } from "./clipboardShortcut";
import { useKeyText } from "../useKeyText";
import { useTerms } from "../terms";

function clipboardBoard(state: WorkbenchState, cols: number): ClipboardBoard {
  const writing = ({ layer, row, col }: { layer: number; row: number; col: number }) =>
    state.pending[keyPendingId(layer, row, col)]?.status === "pending";
  return { layers: state.layers, cols, writing };
}

export interface KeyClipboard {
  /** Copies or pastes for a selection; returns whether it acted. */
  run: (shortcut: "copy" | "paste", selection: WorkbenchState["selection"]) => boolean;
  /** How many keys this page last copied; 0 before any copy. */
  copied: number;
}

/** The step that copies or pastes for a selection, and the keyboard shortcuts. */
export function useKeyClipboard(
  latestStateRef: MutableRefObject<WorkbenchState>,
  report: (message: string) => void,
): KeyClipboard {
  const keyText = useKeyText();
  const term = useTerms();
  const { bundle, io, dispatch } = useWorkbench();
  const cols = bundle.caps.num_cols;
  const board = bundle.boardProfile?.id ?? null;
  // The last copy's text, for a browser that does not let the page read the clipboard.
  const localClipboardRef = useRef<string | null>(null);
  const [copied, setCopied] = useState(0);

  const run = (shortcut: "copy" | "paste", selection: WorkbenchState["selection"]): boolean => {
    const snapshot = latestStateRef.current;
    const plan = planClipboardAction(shortcut, selection, snapshot.uiLayer, clipboardBoard(snapshot, cols));
    if (plan.kind === "ignore") return false;
    if (plan.kind === "blocked") {
      report(plan.message);
      return true;
    }
    const target = plan.target;
    const { layer, row, col } = target;

    if (plan.kind === "copy") {
      const clip = copyKeys(wantOf(snapshot), { board, cols, labels: snapshot.labels }, layer, plan.keys);
      const text = serializeKeyClip(clip);
      localClipboardRef.current = text;
      setCopied(clip.keys.length);
      const done =
        clip.keys.length === 1
          ? `Copied ${keyText.describe(clip.keys[0].action)} from ${keyText.layer(layer)}, r${plan.keys[0].row} c${plan.keys[0].col}.`
          : term("clip.copied", { count: clip.keys.length, layer: keyText.layer(layer) });
      if (!navigator.clipboard?.writeText) {
        report("Copied within GLIDE4RMK; system clipboard access is unavailable.");
        return true;
      }
      void navigator.clipboard.writeText(text).then(
        () => report(done),
        () => report("Copied within GLIDE4RMK; the browser did not allow system clipboard access."),
      );
      return true;
    }

    const paste = async (text: string | null) => {
      const clip = text === null ? null : parseKeyClip(text);
      if (!clip) {
        report("The clipboard does not contain GLIDE4RMK keys.");
        return;
      }
      // Reading the clipboard is asynchronous, so the keys may have moved on.
      const latest = latestStateRef.current;
      const landed = clipFits(clip, board) ? clipLanding(clip, boardGrid(board, latest, cols), target) : null;
      if (!pasteStillTargets(target, clipboardBoard(latest, cols), landed?.ok ? landed.keys : [])) {
        report("Paste cancelled because the selected key changed.");
        return;
      }
      const result = await io.apply("paste_keys", { layer, row, col, text: text as string });
      if (!result.ok) {
        report(result.message);
        return;
      }
      if (landed?.ok && landed.keys.length > 1) {
        dispatch({ type: "select", selection: selectionWith(null, landed.keys, "add") });
        report(term("clip.pasted", { count: landed.keys.length, layer: keyText.layer(layer) }));
      } else {
        report(`Pasted ${keyText.describe(clip.keys[0].action)} to ${keyText.layer(layer)}, r${row} c${col}.`);
      }
    };
    if (!navigator.clipboard?.readText) {
      void paste(localClipboardRef.current);
      return true;
    }
    void navigator.clipboard.readText().then(
      (text) => paste(text),
      () => paste(localClipboardRef.current),
    );
    return true;
  };
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = keyClipboardShortcut(event);
      if (shortcut === null || window.getSelection()?.isCollapsed === false) return;
      if (runRef.current(shortcut, latestStateRef.current.selection)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [latestStateRef]);

  return { run, copied };
}

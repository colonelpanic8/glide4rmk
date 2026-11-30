// Copy and paste of keys, on the system clipboard when the browser allows it
// and inside GLIDE4RMK otherwise. Copy takes every selected key with the
// behaviors they use; paste lands the top-left copied key on the key pasted
// on, as one change (`paste_keys`), and selects the pasted keys. The Ctrl/⌘ C
// and V shortcuts, the key quick menu and the clipboard bar run the same
// steps. The plan is `operations/clipboard.ts`, the clip's text
// `model/clip.ts`, what this workbench holds `clipStore.ts`; this keeps the
// gestures and the system clipboard, and pastes through `io`. The bar shows
// what was copied and a paste ends in a toast; only a refusal goes to the
// canvas pill, until the next copy or paste.

import { useEffect, useRef } from "react";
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
  readClip,
  type ClipboardBoard,
} from "../../operations";
import { sameClip, serializeKeyClip } from "../../model/clip";
import type { MatrixPlace } from "../../model/key-grid";
import { selectedKeys, selectionWith } from "../../model/key-selection";
import { showToast } from "../messages/store";
import { heldKeys, heldOf, magicClipboard, useHeldClip, type HeldClip } from "../clipboard/clipStore";
import { pasteBlocked } from "../clipboard/clipBar";
import { clipboardText, putOnClipboard } from "../clipboard/useMagicClipboard";
import { inClipList, keyClipboardShortcut } from "./clipboardShortcut";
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
  /** What this workbench last copied or pasted. */
  held: HeldClip | null;
  /** The selected keys are what is on the clipboard. */
  selectionCopied: boolean;
  /** The keys a paste on the selection would overwrite; none when it would not land. */
  pasteTargets: () => MatrixPlace[];
}

/** The step that copies or pastes for a selection, and the keyboard shortcuts. */
export function useKeyClipboard(
  latestStateRef: MutableRefObject<WorkbenchState>,
  report: (message: string | null) => void,
): KeyClipboard {
  const keyText = useKeyText();
  const term = useTerms();
  const { bundle, state, io, dispatch } = useWorkbench();
  const cols = bundle.caps.num_cols;
  const board = bundle.boardProfile?.id ?? null;
  const held = useHeldClip();

  const run = (shortcut: "copy" | "paste", selection: WorkbenchState["selection"]): boolean => {
    const snapshot = latestStateRef.current;
    const plan = planClipboardAction(shortcut, selection, snapshot.uiLayer, clipboardBoard(snapshot, cols));
    if (plan.kind === "ignore") return false;
    report(null);
    if (plan.kind === "blocked") {
      report(plan.message);
      return true;
    }
    const target = plan.target;
    const { layer, row, col } = target;

    if (plan.kind === "copy") {
      const clip = copyKeys(wantOf(snapshot), { board, cols, labels: snapshot.labels }, layer, plan.keys);
      const text = serializeKeyClip(clip);
      magicClipboard.copied(heldKeys(clip, text, plan.keys.map(({ row, col }) => ({ row, col }))));
      putOnClipboard(text);
      return true;
    }

    const paste = async (text: string | null) => {
      const read = text === null ? null : readClip(text);
      if (typeof read === "string") {
        report(read);
        return;
      }
      if (read && read.kind !== "keys") {
        report(pasteBlocked(heldOf(read, text as string), "keys", term));
        return;
      }
      const clip = read?.clip;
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
      magicClipboard.pasted(heldKeys(clip, text as string, landed?.ok ? landed.keys : [{ row, col }]));
      if (landed?.ok && landed.keys.length > 1) {
        dispatch({ type: "select", selection: selectionWith(null, landed.keys, "add") });
        showToast(term("clip.pasted", { count: landed.keys.length, layer: keyText.layer(layer) }), { tone: "ok" });
      } else {
        showToast(`Pasted ${keyText.describe(clip.keys[0].action)} to ${keyText.layer(layer)}, r${row} c${col}.`, { tone: "ok" });
      }
    };
    void clipboardText().then(paste);
    return true;
  };
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = keyClipboardShortcut(event);
      if (shortcut === null || window.getSelection()?.isCollapsed === false || inClipList(event.target)) return;
      if (runRef.current(shortcut, latestStateRef.current.selection)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [latestStateRef]);

  const selection = state.selection?.type === "key" ? state.selection : null;
  const selectionCopied =
    held?.kind === "keys" &&
    selection !== null &&
    sameClip(copyKeys(wantOf(state), { board, cols, labels: state.labels }, state.uiLayer, selectedKeys(selection)), held.clip);
  const pasteTargets = (): MatrixPlace[] => {
    if (held?.kind !== "keys" || !selection || !clipFits(held.clip, board)) return [];
    const landed = clipLanding(held.clip, boardGrid(board, state, cols), selection);
    return landed.ok ? landed.keys : [];
  };

  return { run, held, selectionCopied, pasteTargets };
}

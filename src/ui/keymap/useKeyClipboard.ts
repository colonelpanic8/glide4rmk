// Copy and paste of keys, on the system clipboard when the browser allows it
// and inside GLIDE4RMK otherwise. Copy takes every selected key with the
// behaviors they use; paste lands the top-left copied key on the key pasted
// on, as one change (`paste_keys`), and selects the pasted keys. The Ctrl/⌘ C
// and V shortcuts, the key quick menu and the clipboard bar run the same
// steps. The plan is `operations/clipboard.ts`, the clip's text
// `model/clip.ts`, what this workbench holds `clipStore.ts`; this keeps the
// gestures and the system clipboard, and pastes through `io`. The bar shows
// what was copied and a paste ends in a toast; only a refusal goes to the
// canvas pill, until the next copy or paste. On a board that stores lights a
// copy carries each key's light, and the key menu's Paste style
// (`paste_key_style`) pastes only those.

import { useEffect, useRef } from "react";
import type { MutableRefObject } from "react";

import { useWorkbench } from "../state";
import type { WorkbenchState } from "../../workbench";
import {
  boardGrid,
  clipFits,
  clipLanding,
  copyKeys,
  pasteStillTargets,
  planClipboardAction,
  readClip,
  type ClipboardBoard,
  type KeyLed,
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
import { useCapabilities } from "../use-capabilities";
import type { MenuItem } from "../RowMenu";

function clipboardBoard(state: WorkbenchState, cols: number): ClipboardBoard {
  return { layers: state.want.layers, cols };
}

/** Copy, Paste, or Paste style (only the copied keys' lights). */
export type ClipboardStep = "copy" | "paste" | "pasteStyle";

export interface KeyClipboard {
  /** Copies or pastes for a selection; returns whether it acted. */
  run: (step: ClipboardStep, selection: WorkbenchState["selection"]) => boolean;
  /** The key menu's Paste style, on a board that stores lights; else null. */
  styleEntry: MenuItem | null;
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
  const lit = useCapabilities().has("lighting.scenes");
  // The keys with an LED: a copy carries their lights, Paste style lands on them.
  const leds: KeyLed[] = lit ? bundle.model.keys.flatMap(({ row, col, ledId }) => (ledId === undefined ? [] : [{ row, col, led: ledId }])) : [];

  const run = (step: ClipboardStep, selection: WorkbenchState["selection"]): boolean => {
    const snapshot = latestStateRef.current;
    const style = step === "pasteStyle";
    const plan = planClipboardAction(style ? "paste" : step, selection, snapshot.uiLayer, clipboardBoard(snapshot, cols));
    if (plan.kind === "ignore") return false;
    report(null);
    const target = plan.target;
    const { layer, row, col } = target;

    if (plan.kind === "copy") {
      const clip = copyKeys(snapshot.want, { board, cols, labels: snapshot.labels }, layer, plan.keys, leds);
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
      const landed = clipFits(clip, board) ? clipLanding(clip, boardGrid(board, latest.want, cols), target, board) : null;
      if (!pasteStillTargets(target, clipboardBoard(latest, cols))) {
        report("Paste cancelled because the selected key changed.");
        return;
      }
      const result = style
        ? await io.apply("paste_key_style", { layer, row, col, text: text as string, leds })
        : await io.apply("paste_keys", { layer, row, col, text: text as string });
      if (!result.ok) {
        report(result.message);
        return;
      }
      const pasted = landed?.ok ? landed.keys : [{ row, col }];
      const count = pasted.length;
      magicClipboard.pasted(heldKeys(clip, text as string, pasted));
      if (count > 1) dispatch({ type: "select", selection: selectionWith(null, pasted, "add") });
      if (style) {
        const where = keyText.layer(layer);
        showToast(count > 1 ? term("clip.pastedStyleMany", { count, layer: where }) : term("clip.pastedStyleOne", { layer: where }), { tone: "ok" });
      } else if (count > 1) {
        showToast(term("clip.pasted", { count, layer: keyText.layer(layer) }), { tone: "ok" });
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
    sameClip(copyKeys(state.want, { board, cols, labels: state.labels }, state.uiLayer, selectedKeys(selection), leds), held.clip);
  const pasteTargets = (): MatrixPlace[] => {
    if (held?.kind !== "keys" || !selection || !clipFits(held.clip, board)) return [];
    const landed = clipLanding(held.clip, boardGrid(board, state.want, cols), selection, board);
    return landed.ok ? landed.keys : [];
  };

  const heldKeysClip = held?.kind === "keys" ? held.clip : null;
  const styleReason = !heldKeysClip
    ? pasteBlocked(held, "keys", term)
    : !clipFits(heldKeysClip, board)
      ? term("clip.otherBoard")
      : heldKeysClip.keys.some((key) => key.light !== undefined)
        ? null
        : term("clip.styleNoLights");
  const styleEntry: MenuItem | null = lit
    ? {
        id: "pasteStyle",
        label: (held?.count ?? 0) > 1 ? term("clip.pasteStyleMany", { count: held?.count ?? 0 }) : term("clip.pasteStyleOne"),
        disabled: styleReason !== null,
        reason: styleReason ?? undefined,
      }
    : null;

  return { run, held, selectionCopied, pasteTargets, styleEntry };
}

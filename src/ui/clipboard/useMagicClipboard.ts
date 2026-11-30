// Copy and paste of layers, combos and behaviors (the Magic Clipboard; keys
// have their own gestures in ui/keymap/useKeyClipboard.ts). Copy puts the
// text on the system clipboard and the clip in the workbench's store, which
// opens the bar; Paste reads the system clipboard first (the store's text when
// the browser refuses), says where something else pastes, and otherwise runs
// the kind's operation: one change, judged whole by Guard, one Undo step. A
// combo pasted into the keyboard it came from opens in the combo editor, for
// other keys. A toast says what was pasted, renamed or skipped.

import { comboIsEmpty, comboShape } from "../../model/combos";
import { clipCount, copyCombos, copyLayers, readClip, serializeOf, type AnyClip, type ClipKind, type CopiedBehavior } from "../../operations";
import { wantOf } from "../../workbench/draft/want";
import type { IoWriteResult } from "../../workbench/io";
import { showToast } from "../messages/store";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { clipWhat, pasteBlocked } from "./clipBar";
import { heldOf, magicClipboard, useHeldClip } from "./clipStore";

/** Puts text on the system clipboard; says so when the browser does not let it. */
export function putOnClipboard(text: string): void {
  if (!navigator.clipboard?.writeText) {
    showToast("Copied within GLIDE4RMK; system clipboard access is unavailable.");
    return;
  }
  void navigator.clipboard.writeText(text).catch(() => showToast("Copied within GLIDE4RMK; the browser did not allow system clipboard access."));
}

/** The text to paste: the system clipboard's, or this workbench's when the browser refuses. */
export async function clipboardText(): Promise<string | null> {
  const kept = magicClipboard.get()?.text ?? null;
  if (!navigator.clipboard?.readText) return kept;
  try {
    return await navigator.clipboard.readText();
  } catch {
    return kept;
  }
}

export function useMagicClipboard() {
  const { bundle, state, io, dispatch } = useWorkbench();
  const term = useTerms();
  const held = useHeldClip();
  const facts = () => ({ board: bundle.boardProfile?.id ?? null, labels: state.labels });

  const hold = (clip: AnyClip, text: string) => {
    magicClipboard.copied(heldOf(clip, text));
    putOnClipboard(text);
  };
  const copyLayerSlots = (slots: readonly number[]) => {
    const clip = copyLayers(wantOf(state), facts(), [...slots].sort((a, b) => a - b));
    hold({ kind: "layers", clip }, serializeOf({ kind: "layers", clip }));
  };
  /** Each group is one combo stored once per layer. */
  const copyComboGroups = (groups: readonly (readonly number[])[]) => {
    const clip = copyCombos(wantOf(state), facts(), groups);
    hold({ kind: "combos", clip }, serializeOf({ kind: "combos", clip }));
  };
  const copyBehaviors = (items: CopiedBehavior[]) => {
    if (items.length > 0) hold({ kind: "behaviors", items }, serializeOf({ kind: "behaviors", items }));
  };

  /** Pastes what the clipboard holds where `kind` goes; says why not when it holds something else. */
  const paste = async (kind: ClipKind): Promise<boolean> => {
    const text = await clipboardText();
    const clip = text === null ? null : readClip(text);
    if (typeof clip === "string" || clip === null || clip.kind !== kind) {
      const elsewhere = clip && typeof clip !== "string" ? heldOf(clip, text as string) : null;
      showToast(typeof clip === "string" ? clip : (pasteBlocked(elsewhere, kind, term) ?? term("clip.empty")), { tone: "danger" });
      return false;
    }
    const image = wantOf(state);
    let opens: number | null = null;
    let done: IoWriteResult;
    if (clip.kind === "layers") done = await io.pasteLayers(text as string);
    else if (clip.kind === "combos") {
      const [only] = clip.clip.combos;
      const own = clip.clip.combos.length === 1 && image.combos.some((combo) => !comboIsEmpty(combo) && comboShape(combo) === comboShape(only.combo));
      if (own) opens = image.combos.findIndex(comboIsEmpty);
      done = await io.apply("paste_combos", { text: text as string });
    } else done = await io.apply("paste_behaviors", { text: text as string });
    if (!done.ok) {
      if (!done.guarded) showToast(done.message, { tone: "danger" });
      return false;
    }
    magicClipboard.pasted(heldOf(clip, text as string));
    if (opens !== null && opens >= 0) {
      dispatch({ type: "mode", mode: "keymap" });
      dispatch({ type: "select", selection: { type: "combo", index: opens } });
    }
    showToast(done.notes?.join(" ") || term("clip.pastedWhat", { what: clipWhat(clip.kind, clipCount(clip), term) }), { tone: "ok" });
    return true;
  };

  return { held, copyLayers: copyLayerSlots, copyCombos: copyComboGroups, copyBehaviors, paste };
}

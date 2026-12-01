// Which behavior the editor window shows (ADR 0020): one at a time, opened
// from the library, All your behaviors or a kind's list; nothing when closed.
// It ends with the workbench (ADR 0024): the next keyboard opens with no editor.

import type { LibraryKind } from "../library";
import type { BehaviorFocus } from "../focus";
import { createWorkbenchStore, useWorkbenchStore } from "../../workbench-store";

export interface EditorTarget {
  kind: LibraryKind;
  /** A slot to edit, or "new" for one that Apply adds in the first free slot. */
  focus: BehaviorFocus;
}

const target = createWorkbenchStore<EditorTarget | null>(null);

export function openBehaviorEditor(kind: LibraryKind, focus: BehaviorFocus): void {
  target.set({ kind, focus });
}

export function closeBehaviorEditor(): void {
  target.set(null);
}

export function useBehaviorEditor(): EditorTarget | null {
  return useWorkbenchStore(target);
}

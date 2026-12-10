// Whether the read-only code dock beside the canvas is open. Ends with the
// workbench (ui/workbench-store.ts, ADR 0024).

import { createWorkbenchStore, useWorkbenchStore } from "../workbench-store";

const open = createWorkbenchStore(false);

export function setCodeDockOpen(next: boolean): void {
  open.set(next);
}

export function toggleCodeDock(): boolean {
  const next = !open.get();
  open.set(next);
  return next;
}

export function closeCodeDock(): void {
  open.set(false);
}

export function useCodeDockOpen(): boolean {
  return useWorkbenchStore(open);
}

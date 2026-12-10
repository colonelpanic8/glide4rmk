// Whether the Check my layout window is open: one small store so the top bar's
// button opens it and jumping to a finding closes it. Ends with the workbench
// (ui/workbench-store.ts, ADR 0024).

import { createWorkbenchStore, useWorkbenchStore } from "../workbench-store";

const open = createWorkbenchStore(false);

export function openCheckLayout(): void {
  open.set(true);
}

export function closeCheckLayout(): void {
  open.set(false);
}

export function useCheckLayoutOpen(): boolean {
  return useWorkbenchStore(open);
}

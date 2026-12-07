// Test workbenches: one place that builds the context screens read, so a test
// names only what it is about. Overrides are typed (a misspelled or mistyped
// field fails to compile) but partial: a test gives the slice of a bundle or
// state it needs, and the rest is neutral (no keys, no lighting, no pointing).
// For a whole, realistic board, pass a real bundle (openBundle on the offline
// Glove80) instead. Core tests without a screen use harness.ts.

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";
import { WorkbenchContext, type WorkbenchContextValue } from "../ui/state";
import { initialWorkbenchState } from "../workbench/initial-state";
import { testBundle, testState, type DeepPartial } from "./state";
import { DocumentTransferContext, type DocumentTransfer } from "../ui/transfer-actions";
import { mockProvider, type BoardSpec } from "../session/mock/board";
import { openBundle } from "../workbench/open";
import "./wasm";

export type { DeepPartial } from "./state";

export interface TestWorkbenchParts {
  bundle?: DeepPartial<ConnectedBundle>;
  state?: DeepPartial<WorkbenchState>;
  io?: DeepPartial<WorkbenchContextValue["io"]>;
  dispatch?: WorkbenchContextValue["dispatch"];
  history?: DeepPartial<WorkbenchContextValue["history"]>;
}

/** The workbench context for a test: `testState` (state.ts) with a context
 *  around it. */
export function testWorkbench(parts: TestWorkbenchParts = {}): WorkbenchContextValue {
  const bundle = testBundle(parts.bundle);
  const state = testState(parts);
  return {
    bundle,
    state,
    dispatch: parts.dispatch ?? (() => {}),
    io: (parts.io ?? {}) as WorkbenchContextValue["io"],
    history: {
      canUndo: false,
      canRedo: false,
      phase: "idle",
      error: null,
      undoLabel: null,
      redoLabel: null,
      undo: async () => {},
      redo: async () => {},
      ...(parts.history as object | undefined),
    } as WorkbenchContextValue["history"],
  };
}

/** Renders a screen inside a test workbench (and, when given, a document transfer). */
export function renderInWorkbench(
  node: ReactNode,
  parts: TestWorkbenchParts = {},
  transfer?: DeepPartial<DocumentTransfer>,
): string {
  const inner = transfer ? (
    <DocumentTransferContext value={transfer as DocumentTransfer}>{node}</DocumentTransferContext>
  ) : (
    node
  );
  return renderToStaticMarkup(<WorkbenchContext value={testWorkbench(parts)}>{inner}</WorkbenchContext>);
}

/** Renders a screen on a simulated board, opened as the app opens it (`openBundle`). */
export async function renderOnBoard(
  board: BoardSpec,
  node: ReactNode,
  transfer: DeepPartial<DocumentTransfer> = { workspaceName: "layout", migrationTarget: null },
): Promise<string> {
  const session = await mockProvider(board).connect();
  try {
    const bundle = await openBundle(session);
    return renderInWorkbench(node, { bundle, state: initialWorkbenchState(bundle) }, transfer);
  } finally {
    await session.close();
  }
}

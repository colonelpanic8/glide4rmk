// The ways a key or slot may switch a layer, and how each single-action switch
// is built and recognized. Pure; the screens attach two-voice names and hints
// in `ui/keymap/layer-kinds.ts`.
//
// Not offered: "make default" (DefaultLayer, PersistentDefaultLayer). Bound to a
// key it can leave the keyboard starting on a layer with no way back, so the
// app never offers it. A layout that already has one still shows it, imports,
// round-trips and can be cleared or replaced; Guard judges it as before.

import type { Action } from "./action-types";

export type LayerKind = "LayerOn" | "HoldTap" | "OneShotLayer" | "LayerToggle" | "LayerToggleOnly";

/** A way of switching that is one action (not "hold layer, tap key", which is a whole key). */
export type LayerActionKind = Exclude<LayerKind, "HoldTap">;

export const LAYER_KIND_IDS: readonly LayerKind[] = [
  "LayerOn",
  "HoldTap",
  "OneShotLayer",
  "LayerToggle",
  "LayerToggleOnly",
];

/** The ways a single action can switch a layer: for a behavior's slot or a macro step. */
export const LAYER_ACTION_KIND_IDS: readonly LayerActionKind[] = LAYER_KIND_IDS.filter(
  (id): id is LayerActionKind => id !== "HoldTap",
);

export function layerAction(kind: LayerActionKind, layer: number): Action {
  return { [kind]: layer } as Record<LayerActionKind, number> as Action;
}

/** The offered single-action layer switch an action represents, or null for any
 *  other action (including unoffered DefaultLayer / PersistentDefaultLayer). */
export function layerActionOf(action: Action): { kind: LayerActionKind; layer: number } | null {
  if (typeof action !== "object" || action === null) return null;
  const record = action as Record<string, unknown>;
  const kind = LAYER_ACTION_KIND_IDS.find((id) => typeof record[id] === "number");
  return kind ? { kind, layer: record[kind] as number } : null;
}

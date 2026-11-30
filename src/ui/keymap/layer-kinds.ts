// How a key or step switches a layer, in the words GLIDE uses: shared by
// Switch Layer, the layers Pick Key lists and the slot picker. No React.
//
// Not offered: "make default" (DefaultLayer, PersistentDefaultLayer). Bound to a
// key it can leave the keyboard starting on a layer with no way back, so the
// app never offers it. A layout that already has one still shows it, imports,
// round-trips and can be cleared or replaced; Guard judges it as before.

import type { Action } from "../../model/action-types";
import type { TermId } from "../terms";

export type LayerKind = "LayerOn" | "HoldTap" | "OneShotLayer" | "LayerToggle" | "LayerToggleOnly";

/** A way of switching that is one action (not "hold layer, tap key", which is a whole key). */
export type LayerActionKind = Exclude<LayerKind, "HoldTap">;

/** A way of switching, with its name and hint in the app's two voices (terms.ts). */
export interface LayerKindOption<K extends LayerKind = LayerKind> {
  id: K;
  label: TermId;
  hint: TermId;
}

const option = <K extends LayerKind>(id: K): LayerKindOption<K> => ({ id, label: `layerKind.${id}`, hint: `layerKind.${id}.hint` });

export const LAYER_KINDS: ReadonlyArray<LayerKindOption> = [
  option("LayerOn"),
  option("HoldTap"),
  option("OneShotLayer"),
  option("LayerToggle"),
  option("LayerToggleOnly"),
];

/** The ways a single action can switch a layer: for a behavior's slot or a macro step. */
export const LAYER_ACTION_KINDS = LAYER_KINDS.filter(
  (kind): kind is LayerKindOption<LayerActionKind> => kind.id !== "HoldTap",
);

export function layerAction(kind: LayerActionKind, layer: number): Action {
  return { [kind]: layer } as Record<LayerActionKind, number> as Action;
}

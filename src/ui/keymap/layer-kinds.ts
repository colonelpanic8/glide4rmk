// Screen wording for the offered layer-switch kinds: shared by Switch Layer,
// the layers Pick Key lists and the slot picker. Stays in `ui/` because it
// maps the model's kinds (`model/layer-kinds.ts`, which holds the offered ids,
// the "no make default" rule and `layerAction`) to the screen's two-voice terms
// (`ui/terms.ts`). No React.

import {
  LAYER_ACTION_KIND_IDS,
  LAYER_KIND_IDS,
  layerAction,
  type LayerActionKind,
  type LayerKind,
} from "../../model/layer-kinds";
import type { TermId } from "../terms";

export { layerAction, type LayerActionKind, type LayerKind };

/** A way of switching, with its name and hint in the app's two voices (terms.ts). */
export interface LayerKindOption<K extends LayerKind = LayerKind> {
  id: K;
  label: TermId;
  hint: TermId;
}

const option = <K extends LayerKind>(id: K): LayerKindOption<K> => ({ id, label: `layerKind.${id}`, hint: `layerKind.${id}.hint` });

export const LAYER_KINDS: ReadonlyArray<LayerKindOption> = LAYER_KIND_IDS.map((id) => option(id));

/** The ways a single action can switch a layer: for a behavior's slot or a macro step. */
export const LAYER_ACTION_KINDS: ReadonlyArray<LayerKindOption<LayerActionKind>> = LAYER_ACTION_KIND_IDS.map((id) => option(id));

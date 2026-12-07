// What an action does, drawn as a small key face (as on the keyboard): how a
// behavior editor's card shows what a pattern or an output does at a glance.

import type { Action, KeyAction } from "../../../model/action-types";
import { KeyPreview } from "../../canvas/KeyPreview";
import { keyFace } from "../../keyface/keyFace";
import { useFaceContext } from "../../keyface/useFaceContext";
import { useWorkbench } from "../../state";
import { cx } from "../../kit";

/** `action` for one action; `binding` for a whole key (a fork's outputs). */
export function ActionCap({ action = "No", binding, size = "md" }: { action?: Action; binding?: KeyAction; size?: "md" | "lg" }) {
  const { state } = useWorkbench();
  const face = useFaceContext();
  return (
    <span
      aria-hidden
      className={cx(
        "flex shrink-0 items-center justify-center rounded-md border border-line-strong bg-cap",
        size === "lg" ? "size-12" : "size-9",
        (binding ?? action) === "No" && "opacity-40",
      )}
    >
      <KeyPreview glyph={keyFace(binding ?? { Single: action }, state.want.morse, face)} />
    </span>
  );
}

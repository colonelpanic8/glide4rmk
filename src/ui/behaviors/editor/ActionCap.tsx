// What an action does, drawn as a small key face (as on the keyboard): how a
// behavior editor's card shows what a pattern or an output does at a glance.

import type { Action } from "../../../model/action-types";
import { KeyPreview } from "../../canvas/KeyPreview";
import { keyFace } from "../../keyface/keyFace";
import { useFaceContext } from "../../keyface/useFaceContext";
import { useWorkbench } from "../../state";
import { cx } from "../../kit";

export function ActionCap({ action, size = "md" }: { action: Action; size?: "md" | "lg" }) {
  const { state } = useWorkbench();
  const face = useFaceContext();
  return (
    <span
      aria-hidden
      className={cx(
        "flex shrink-0 items-center justify-center rounded-md border border-line-strong bg-cap",
        size === "lg" ? "size-12" : "size-9",
        action === "No" && "opacity-40",
      )}
    >
      <KeyPreview glyph={keyFace({ Single: action }, state.morse, face)} />
    </span>
  );
}

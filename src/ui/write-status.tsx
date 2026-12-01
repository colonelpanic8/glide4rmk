// The save footer shared by the whole-value editors.

import type { ReactNode } from "react";
import { Button } from "./kit";

/** Save / reset footer shared by the whole-value editors. */
export function SaveBar({
  dirty,
  writing,
  onSave,
  onReset,
  saveLabel = "Save",
  writingLabel = "Writing…",
  resetLabel = "Reset",
  saveDisabled = false,
  className = "mt-4 flex items-center gap-2 border-t border-line-soft pt-4",
  children,
}: {
  dirty: boolean;
  writing: boolean;
  onSave: () => void;
  onReset: () => void;
  saveLabel?: string;
  writingLabel?: string;
  resetLabel?: string;
  /** Additional reason the save is unavailable (invalid input, over capacity). */
  saveDisabled?: boolean;
  className?: string;
  /** Trailing content: capacity warnings, "Saved ✓", a write-status line. */
  children?: ReactNode;
}) {
  return (
    <div className={className}>
      <Button
        variant="primary"
        disabled={!dirty || writing || saveDisabled}
        onClick={onSave}
      >
        {writing ? writingLabel : saveLabel}
      </Button>
      <Button variant="ghost" disabled={!dirty || writing} onClick={onReset}>
        {resetLabel}
      </Button>
      {children}
    </div>
  );
}

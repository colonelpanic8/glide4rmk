// Beside the connection chip, after lights were sent to a split keyboard: the
// other half still shows its old lights, or is not linked, as the keyboard
// last said (state.device.otherHalf, checked by the send; workbench/draft/other-half.ts).
// On a phone it is a warning sign and Check again, its words in the title, as
// the try-out chip (TryOutPill.tsx) does, so the 390 px bar keeps it whole.

import { useState } from "react";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { WarningIcon } from "../icons";

export function OtherHalfPill() {
  const { state, io } = useWorkbench();
  const term = useTerms();
  const [asking, setAsking] = useState(false);
  const otherHalf = state.device.otherHalf;
  if (otherHalf !== "behind" && otherHalf !== "unlinked") return null;
  const behind = otherHalf === "behind";
  const askAgain = () => {
    setAsking(true);
    void io.checkOtherHalf().finally(() => setAsking(false));
  };
  return (
    <span
      role="status"
      title={term(behind ? "send.otherHalfBehindWhy" : "send.otherHalfUnlinkedWhy")}
      aria-label={term(behind ? "send.otherHalfBehind" : "send.otherHalfUnlinked")}
      className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-warn/60 bg-warn/10 pr-1 pl-3 text-body whitespace-nowrap text-ink"
      data-other-half={otherHalf}
    >
      <WarningIcon size={13} className="text-warn sm:hidden" />
      <span className="max-sm:hidden">{term(behind ? "send.otherHalfBehind" : "send.otherHalfUnlinked")}</span>
      <button
        type="button"
        disabled={asking}
        onClick={askAgain}
        className="cursor-pointer rounded-full px-2 py-0.5 text-mute hover:text-ink disabled:cursor-default disabled:opacity-60"
      >
        {term("send.otherHalfCheck")}
      </button>
    </span>
  );
}

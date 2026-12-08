// Beside the connection chip: try-out lights the keyboard still shows, left
// from an earlier visit or another tab. They sit over the stored lights, so
// Clear on a layer cannot reach them; Clear here takes them off without
// turning Try out on. When the window closes they go too (useClearTryOutOnClose.ts).

import { useState } from "react";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { showToast } from "../messages/store";
import { useTryOut } from "../keymap/useTryOut";

export function TryOutPill() {
  const { state } = useWorkbench();
  const tryOut = useTryOut();
  const term = useTerms();
  const [clearing, setClearing] = useState(false);
  if (!tryOut.offered || tryOut.on || Object.keys(state.applied).length === 0) return null;
  const clear = () => {
    setClearing(true);
    void tryOut.clear().then((result) => {
      setClearing(false);
      if (!result.ok) showToast(term("tryOut.clearFailed"), { tone: "danger" });
    });
  };
  return (
    <span
      role="status"
      title={term("tryOut.leftoverWhy")}
      className="flex h-8 items-center gap-1 rounded-full border border-warn/60 bg-warn/10 pr-1 pl-3 text-body text-ink"
      data-try-out-left
    >
      {term("tryOut.leftover")}
      <button
        type="button"
        disabled={clearing}
        onClick={clear}
        className="cursor-pointer rounded-full px-2 py-0.5 text-mute hover:text-ink disabled:cursor-default disabled:opacity-60"
      >
        Clear
      </button>
    </span>
  );
}

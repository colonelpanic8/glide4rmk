// When the window closes, try-out lights still on the keyboard are cleared,
// best effort: the page may go before the keyboard answers. Without this they
// stay until a restart, over the stored lights, after GLIDE4RMK has gone.

import { useEffect, useRef } from "react";
import { useWorkbench } from "../state";
import { useTryOut } from "../keymap/useTryOut";

/** Clears the keyboard's try-out lights when the window closes, best effort. */
export function useClearTryOutOnClose() {
  const { state, io } = useWorkbench();
  const tryOut = useTryOut();
  const lit = useRef(false);
  lit.current = tryOut.offered && Object.keys(state.applied).length + Object.keys(state.tryOut).length > 0;
  useEffect(() => {
    const leave = () => {
      if (lit.current) void io.clearTryOut();
    };
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [io]);
}

// Dragging a behavior editor's card by its grip onto another to swap what they
// do, as GLIDE's tap-dance and mod-morph editors: the card under the pointer is
// the target (cards carry `data-card-id`); letting go elsewhere does nothing.
// Alt + ↑/↓ on a grip swaps with the card above or below.

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";

export interface CardSwap {
  /** The card being dragged, and the one it would swap with. */
  from: string | null;
  over: string | null;
  start: (event: ReactPointerEvent<HTMLElement>, id: string) => void;
  onKey: (event: ReactKeyboardEvent<HTMLElement>, id: string) => void;
}

export function useCardSwap(swappable: readonly string[], onSwap: (from: string, to: string) => void): CardSwap {
  const [from, setFrom] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  const start = (event: ReactPointerEvent<HTMLElement>, id: string) => {
    event.preventDefault();
    event.stopPropagation();
    let target: string | null = null;
    const cardAt = (moving: PointerEvent) => {
      const to = document.elementFromPoint(moving.clientX, moving.clientY)?.closest<HTMLElement>("[data-card-id]")?.dataset.cardId;
      return to && to !== id && swappable.includes(to) ? to : null;
    };
    const move = (moving: PointerEvent) => {
      target = cardAt(moving);
      setOver(target);
    };
    const end = (ending: PointerEvent) => {
      const to = ending.type === "pointerup" ? (cardAt(ending) ?? target) : null;
      stop.current();
      if (to) onSwap(id, to);
    };
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      setFrom(null);
      setOver(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    setFrom(id);
  };

  const onKey = (event: ReactKeyboardEvent<HTMLElement>, id: string) => {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    const to = swappable[swappable.indexOf(id) + (event.key === "ArrowUp" ? -1 : 1)];
    if (!to) return;
    event.preventDefault();
    onSwap(id, to);
  };

  return { from, over, start, onKey };
}

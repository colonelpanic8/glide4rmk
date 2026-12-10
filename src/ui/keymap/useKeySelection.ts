// Selecting several keys on the keymap canvas (model/key-selection.ts): ⌘ on
// Apple computers, Ctrl elsewhere, with a click adds or removes a key, and held
// through a drag does the same for every key the pointer crosses; Shift with a
// click extends to that key. A secondary click (Ctrl with a click on a Mac)
// never selects.
// From the keyboard the same modifiers work with Enter or Space. While the
// canvas is choosing keys (the Key lighting tab's Select, a pick for a status
// setup) a plain press does it. A drag that selects never moves a key, tracks
// pointer moves under the finger on touch (where implicit pointer capture stops
// pointerenter from firing on other keys), and ends when the pointer is let go
// anywhere or the window loses it.

import { useEffect, useMemo, useState } from "react";
import type { KeyPlace } from "../../model/key-moves";
import { secondaryPress, selectedKeys, selectGesture, selectionExtended, type Held, type SelectHow } from "../../model/key-selection";
import { detectOs } from "../preferences";
import { useWorkbench } from "../state";

/** The computer this page runs on is an Apple one: its modifiers decide. */
export const onApple = () => detectOs() === "mac";
const idOf = (key: KeyPlace) => `${key.row},${key.col}`;

/** The interactive key at `element` (within `scope`, when given), or null. */
export function keyAtElement(element: Element | null, scope?: Element | null): KeyPlace | null {
  const key = element?.closest<Element>("[data-key-row][data-key-col]:not(.key-static)");
  if (!key || (scope && !scope.contains(key))) return null;
  const rawRow = key.getAttribute("data-key-row");
  const rawCol = key.getAttribute("data-key-col");
  if (!rawRow || !rawCol) return null;
  const row = Number(rawRow);
  const col = Number(rawCol);
  return Number.isFinite(row) && Number.isFinite(col) ? { row, col } : null;
}

const keyAtPoint = (clientX: number, clientY: number, scope: Element | null): KeyPlace | null =>
  typeof document === "undefined" || typeof document.elementFromPoint !== "function"
    ? null
    : keyAtElement(document.elementFromPoint(clientX, clientY), scope);

export interface SelectDragStart {
  /** Key the press began on, so moves over it do not select it again. */
  key?: KeyPlace;
  /** Pointer that started the drag; other pointers are ignored until it ends. */
  pointerId?: number;
  /** Canvas element the drag began in, so hit-testing stays within it. */
  scope?: Element | null;
}

/** The selecting drag under way: from a press that selected until the pointer
 *  is let go or cancelled anywhere on what it listens to, or that loses focus.
 *  Also follows `pointermove` via `keyAt` so touch drags select across keys
 *  despite implicit pointer capture on the starting element. */
export function selectDrag(keyAt: (x: number, y: number, scope: Element | null) => KeyPlace | null = keyAtPoint) {
  // What the drag does to each key it crosses (null: nothing, yet it selects); undefined between drags.
  let how: SelectHow | null | undefined;
  let pointerId: number | null = null;
  let scope: Element | null = null;
  const visited = new Set<string>();

  const samePointer = (event: Event) => {
    if (pointerId === null) return true;
    const id = (event as Partial<PointerEvent>).pointerId;
    return typeof id !== "number" || id === pointerId;
  };

  const end = () => {
    how = undefined;
    pointerId = null;
    scope = null;
    visited.clear();
  };

  const onEnd = (event: Event) => {
    if (event.type === "blur" || samePointer(event)) end();
  };

  const visit = (key: KeyPlace): SelectHow | null => {
    if (!how) return null;
    const id = idOf(key);
    if (visited.has(id)) return null;
    visited.add(id);
    return how;
  };

  const ENDS = ["pointerup", "pointercancel", "blur"];
  return {
    start: (next: SelectHow | null, from?: SelectDragStart) => {
      how = next;
      pointerId = from?.pointerId ?? null;
      scope = from?.scope ?? null;
      visited.clear();
      if (from?.key) visited.add(idOf(from.key));
    },
    end,
    /** Whether a drag that selects is under way. */
    active: () => how !== undefined,
    /** What a key the drag crosses gets; null when it gets nothing. */
    crossing: () => how ?? null,
    /** Claims a key for this drag once; returns the action to apply, or null. */
    visit,
    listen(target: EventTarget, onCross?: (key: KeyPlace, how: SelectHow) => void) {
      const onMove = (event: Event) => {
        if (!how || !onCross || !samePointer(event)) return;
        const move = event as PointerEvent;
        // Touch has no hover state; mouse and pen drag only while the primary button is held.
        if (move.pointerType !== "touch" && !(move.buttons & 1)) {
          end();
          return;
        }
        move.preventDefault?.();
        const key = keyAt(move.clientX, move.clientY, scope);
        if (!key) return;
        const action = visit(key);
        if (action) onCross(key, action);
      };
      target.addEventListener("pointermove", onMove);
      for (const name of ENDS) target.addEventListener(name, onEnd);
      return () => {
        target.removeEventListener("pointermove", onMove);
        for (const name of ENDS) target.removeEventListener(name, onEnd);
      };
    },
  };
}

export function useKeySelection(choosing: "one" | "many" | null) {
  const { bundle, state, dispatch } = useWorkbench();
  const chosen = useMemo(() => new Set(selectedKeys(state.selection).map(idOf)), [state.selection]);
  const [drag] = useState(() => selectDrag());
  useEffect(
    () =>
      drag.listen(window, (key, how) => {
        dispatch({ type: "selectKeys", keys: [{ row: key.row, col: key.col }], how });
      }),
    [drag, dispatch],
  );

  const apple = useMemo(onApple, []);

  /** Selects as `held` says; what a drag from here would do to the keys it crosses, or undefined when it does not select. */
  const act = (key: KeyPlace, held: Held): SelectHow | null | undefined => {
    const gesture = selectGesture(choosing, held, apple);
    const place = { row: key.row, col: key.col };
    if (gesture === null) return undefined;
    if (gesture === "only") dispatch({ type: "select", selection: { type: "key", ...place } });
    else if (gesture === "extend") dispatch({ type: "select", selection: selectionExtended(state.selection, place, bundle.model.keys) });
    else {
      const how = chosen.has(idOf(key)) ? "remove" : "add";
      dispatch({ type: "selectKeys", keys: [place], how });
      return how;
    }
    return null;
  };

  return {
    /** How many keys are selected. */
    count: chosen.size,
    has: (key: KeyPlace) => chosen.has(idOf(key)),
    /** A secondary press opens the quick menu: no click, Paint, move or selection. */
    secondary: (event: Held & { button: number }) => secondaryPress(event, apple),
    /** A press on a key: whether it changed the selection, and so is no click, Paint or move. */
    press(key: KeyPlace, event: Held & { button: number; pointerId?: number; currentTarget?: EventTarget | null }): boolean {
      const how = secondaryPress(event, apple) ? undefined : act(key, event);
      if (how === undefined) drag.end();
      else {
        const scope = event.currentTarget instanceof Element ? event.currentTarget.closest("svg") : null;
        drag.start(how, { key, pointerId: event.pointerId, scope });
      }
      return how !== undefined;
    },
    /** The pointer came onto a key with the button down: whether a selecting drag took it. */
    cross(key: KeyPlace): boolean {
      if (!drag.active()) return false;
      const how = drag.visit(key);
      if (how) dispatch({ type: "selectKeys", keys: [{ row: key.row, col: key.col }], how });
      return true;
    },
    /** Enter or Space on a key: whether it changed the selection. */
    activate: (key: KeyPlace, event: Held) => act(key, event) !== undefined,
    /** Whether the press under way selects: such a drag does not pick the key up. */
    dragSelects: drag.active,
  };
}

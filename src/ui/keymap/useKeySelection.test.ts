// A drag that selects keys lasts from the press that selected until the
// pointer is let go, wherever that happens, and follows touch moves under the
// finger where implicit pointer capture stops pointerenter from firing.

import { describe, expect, it, vi } from "vitest";
import type { KeyPlace } from "../../model/key-moves";
import type { SelectHow } from "../../model/key-selection";
import { selectDrag } from "./useKeySelection";

const pointerEvent = (
  type: string,
  init: { pointerId?: number; pointerType?: string; clientX?: number; clientY?: number; buttons?: number } = {},
) => Object.assign(new Event(type, { cancelable: true }), init);

describe("a selecting drag", () => {
  const listening = (keyAt?: (x: number, y: number, scope: Element | null) => KeyPlace | null) => {
    const window = new EventTarget();
    const drag = selectDrag(keyAt);
    const crossed: Array<{ key: KeyPlace; how: SelectHow }> = [];
    const stop = drag.listen(window, (key, how) => crossed.push({ key, how }));
    return { window, drag, crossed, stop };
  };

  it.each(["pointerup", "pointercancel", "blur"])("ends on %s anywhere, so a later drag from the background selects nothing", (event) => {
    const { window, drag, crossed } = listening(() => ({ row: 0, col: 1 }));
    drag.start("add", { key: { row: 0, col: 0 }, pointerId: 1 });
    window.dispatchEvent(new Event(event));
    expect(drag.active()).toBe(false);
    expect(drag.crossing()).toBeNull();
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 1, pointerType: "touch", clientX: 20, clientY: 10 }));
    expect(crossed).toEqual([]);
  });

  it("selects nothing more after a press that only picked one key, yet still holds the drag", () => {
    const { window, drag, crossed } = listening(() => ({ row: 0, col: 1 }));
    drag.start(null, { key: { row: 0, col: 0 }, pointerId: 1 });
    expect(drag.active()).toBe(true);
    expect(drag.crossing()).toBeNull();
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 1, pointerType: "touch", clientX: 20, clientY: 10 }));
    expect(crossed).toEqual([]);
  });

  it("follows touch pointermove across keys, skips gaps, and deduplicates repeated moves over the same key", () => {
    const map: Record<number, KeyPlace | null> = {
      10: { row: 0, col: 0 },
      20: { row: 0, col: 1 },
      30: null,
      40: { row: 0, col: 2 },
    };
    const { window, drag, crossed } = listening((x) => map[x] ?? null);
    drag.start("add", { key: { row: 0, col: 0 }, pointerId: 7 });

    // Moves staying on the starting key do not select it again.
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: 10, clientY: 5 }));
    // Repeated moves over (0, 1), a gap, (0, 2), and back onto (0, 1).
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: 20, clientY: 5 }));
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: 20, clientY: 6 }));
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: 30, clientY: 5 }));
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: 40, clientY: 5 }));
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: 20, clientY: 5 }));

    expect(crossed).toEqual([
      { key: { row: 0, col: 1 }, how: "add" },
      { key: { row: 0, col: 2 }, how: "add" },
    ]);
  });

  it("removes keys during a touch drag started with remove", () => {
    const { window, drag, crossed } = listening((x) => (x === 20 ? { row: 0, col: 1 } : { row: 0, col: 2 }));
    drag.start("remove", { key: { row: 0, col: 0 }, pointerId: 4 });
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 4, pointerType: "touch", clientX: 20, clientY: 5 }));
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 4, pointerType: "touch", clientX: 40, clientY: 5 }));
    expect(crossed).toEqual([
      { key: { row: 0, col: 1 }, how: "remove" },
      { key: { row: 0, col: 2 }, how: "remove" },
    ]);
  });

  it("ignores moves and ends from another pointer while the active touch pointer is dragging", () => {
    const { window, drag, crossed } = listening((x) => ({ row: 0, col: x }));
    drag.start("add", { key: { row: 0, col: 0 }, pointerId: 7 });

    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 9, pointerType: "touch", clientX: 1, clientY: 5 }));
    window.dispatchEvent(pointerEvent("pointerup", { pointerId: 9, pointerType: "touch" }));
    window.dispatchEvent(pointerEvent("pointercancel", { pointerId: 9, pointerType: "touch" }));
    expect(drag.active()).toBe(true);
    expect(crossed).toEqual([]);

    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: 2, clientY: 5 }));
    expect(crossed).toEqual([{ key: { row: 0, col: 2 }, how: "add" }]);

    window.dispatchEvent(pointerEvent("pointerup", { pointerId: 7, pointerType: "touch" }));
    expect(drag.active()).toBe(false);
  });

  it("deduplicates mouse pointerenter (visit) and pointermove, and ends mouse drag when the button is released", () => {
    const keyAt = vi.fn(() => ({ row: 0, col: 1 }));
    const { window, drag, crossed } = listening(keyAt);
    drag.start("add", { key: { row: 0, col: 0 }, pointerId: 1 });

    // pointerenter claims (0, 1) first; the following pointermove over it does not double-fire.
    expect(drag.visit({ row: 0, col: 1 })).toBe("add");
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", buttons: 1, clientX: 20, clientY: 5 }));
    expect(crossed).toEqual([]);

    // Moving with no primary button held ends the mouse drag.
    window.dispatchEvent(pointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", buttons: 0, clientX: 30, clientY: 5 }));
    expect(drag.active()).toBe(false);
  });
});

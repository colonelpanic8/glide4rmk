import { describe, expect, it } from "vitest";
import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { pasteStillTargets, planClipboardAction, type ClipboardBoard } from "./clipboard";
import type { KeyPlace } from "./keys";

describe("copy/paste policy", () => {
  const enter = { Single: { Key: { Hid: "Enter" } } } as KeyAction;
  const board: ClipboardBoard = {
    cols: 2,
    layers: [["No", enter] as KeyAction[]],
    writing: () => false,
  };
  const selection = { type: "key", col: 1, row: 0 } as const;

  it("copies and pastes the selected key", () => {
    expect(planClipboardAction("copy", selection, 0, board)).toEqual({
      kind: "copy",
      target: { layer: 0, row: 0, col: 1, action: enter },
      keys: [{ layer: 0, row: 0, col: 1, action: enter }],
    });
    expect(planClipboardAction("paste", selection, 0, board).kind).toBe("paste");
  });

  it("ignores keystrokes without a shortcut, a key selection, or a key", () => {
    expect(planClipboardAction(null, selection, 0, board).kind).toBe("ignore");
    expect(planClipboardAction("copy", { type: "encoder", id: 0 }, 0, board).kind).toBe("ignore");
    expect(planClipboardAction("copy", { type: "key", row: 4, col: 0 }, 0, board).kind).toBe(
      "ignore",
    );
  });

  it("refuses to paste over a key whose write is still in flight", () => {
    const busy = { ...board, writing: ({ layer, row, col }: KeyPlace) => layer === 0 && row === 0 && col === 1 };
    expect(planClipboardAction("paste", selection, 0, busy).kind).toBe("blocked");
    // Copying reads what is already there, so it is never blocked.
    expect(planClipboardAction("copy", selection, 0, busy).kind).toBe("copy");
  });

  it("drops a paste whose key changed while the clipboard was read", () => {
    const target = { layer: 0, row: 0, col: 1, action: enter };
    expect(pasteStillTargets(target, board)).toBe(true);
    expect(pasteStillTargets(target, { ...board, layers: [["No", "No"]] })).toBe(false);
    expect(
      pasteStillTargets(target, { ...board, writing: () => true }),
    ).toBe(false);
  });

  it("copies every selected key, the last selected the target", () => {
    const plan = planClipboardAction("copy", { type: "key", row: 0, col: 1, more: [{ row: 0, col: 0 }] }, 0, board);
    expect(plan.kind === "copy" && plan.keys.map(({ col, action }) => [col, action])).toEqual([[0, "No"], [1, enter]]);
  });

  it("drops a paste when a key it lands on has a write in flight", () => {
    const target = { layer: 0, row: 0, col: 1, action: enter };
    const busy = { ...board, writing: ({ col }: KeyPlace) => col === 0 };
    expect(pasteStillTargets(target, busy)).toBe(true);
    expect(pasteStillTargets(target, busy, [{ row: 0, col: 0 }])).toBe(false);
  });
});

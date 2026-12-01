import { describe, expect, it } from "vitest";
import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { pasteStillTargets, planClipboardAction, type ClipboardBoard } from "./clipboard";

describe("copy/paste policy", () => {
  const enter = { Single: { Key: { Hid: "Enter" } } } as KeyAction;
  const board: ClipboardBoard = {
    cols: 2,
    layers: [["No", enter] as KeyAction[]],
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

  it("drops a paste whose key changed while the clipboard was read", () => {
    const target = { layer: 0, row: 0, col: 1, action: enter };
    expect(pasteStillTargets(target, board)).toBe(true);
    expect(pasteStillTargets(target, { ...board, layers: [["No", "No"]] })).toBe(false);
  });

  it("copies every selected key, the last selected the target", () => {
    const plan = planClipboardAction("copy", { type: "key", row: 0, col: 1, more: [{ row: 0, col: 0 }] }, 0, board);
    expect(plan.kind === "copy" && plan.keys.map(({ col, action }) => [col, action])).toEqual([[0, "No"], [1, enter]]);
  });
});

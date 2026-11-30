import { describe, expect, it } from "vitest";
import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { noModifiers } from "./slots";
import { parseKeyActionClipboard, serializeKeyAction } from "./clip";

describe("key-action clipboard", () => {
  it("round-trips a complete structured KeyAction", () => {
    const action: KeyAction = {
      TapHold: [
        { KeyWithModifier: ["Kc1", { ...noModifiers(), left_shift: true }] },
        {
          LayerOnWithModifier: [
            3,
            { ...noModifiers(), left_ctrl: true, right_alt: true },
          ],
        },
        7,
      ],
    } as KeyAction;

    const pasted = parseKeyActionClipboard(serializeKeyAction(action));

    expect(pasted).toEqual(action);
    expect(pasted).not.toBe(action);
  });

  it("rejects labels, ordinary JSON, and unknown payload versions", () => {
    expect(parseKeyActionClipboard("Enter")).toBeNull();
    expect(
      parseKeyActionClipboard('{"Single":{"Key":{"Hid":"A"}}}'),
    ).toBeNull();
    expect(
      parseKeyActionClipboard(
        '{"kind":"rynkbench/key-action","version":2,"action":"No"}',
      ),
    ).toBeNull();
  });

  it("rejects malformed actions before they can enter optimistic state", () => {
    expect(
      parseKeyActionClipboard(
        '{"kind":"rynkbench/key-action","version":1,"action":{"TapHold":null}}',
      ),
    ).toBeNull();
    expect(
      parseKeyActionClipboard(
        '{"kind":"rynkbench/key-action","version":1,"action":{"Single":{"Modifier":{}}}}',
      ),
    ).toBeNull();
  });
});

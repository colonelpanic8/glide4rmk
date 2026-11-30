import { describe, expect, it } from "vitest";
import { isTextEditingTarget, keyClipboardShortcut } from "./clipboardShortcut";

describe("key clipboard shortcuts", () => {
  const event = (overrides: Record<string, unknown> = {}) =>
    ({
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      key: "c",
      target: null,
      ...overrides,
    }) as KeyboardEvent;

  it("recognizes Ctrl/Cmd+C and Ctrl/Cmd+V", () => {
    expect(keyClipboardShortcut(event())).toBe("copy");
    expect(
      keyClipboardShortcut(event({ ctrlKey: false, metaKey: true, key: "V" })),
    ).toBe("paste");
  });

  it("does not intercept text editors or modified shortcuts", () => {
    expect(
      keyClipboardShortcut(event({ target: { tagName: "INPUT" } })),
    ).toBeNull();
    expect(
      keyClipboardShortcut(event({ target: { isContentEditable: true } })),
    ).toBeNull();
    expect(keyClipboardShortcut(event({ altKey: true }))).toBeNull();
    expect(keyClipboardShortcut(event({ shiftKey: true }))).toBeNull();
  });

  it("recognizes nested textbox content as editing", () => {
    expect(
      isTextEditingTarget({
        closest: () => ({ role: "textbox" }),
      } as unknown as EventTarget),
    ).toBe(true);
  });
});

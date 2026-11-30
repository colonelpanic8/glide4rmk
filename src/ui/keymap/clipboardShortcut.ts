// Which keystrokes are the key clipboard's: Ctrl or Command with C or V, never
// while a text field has the focus.

/** Clipboard shortcuts belong to the canvas, never to a text-editing control. */
export function isTextEditingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as {
    tagName?: string;
    isContentEditable?: boolean;
    closest?: (selector: string) => unknown;
  };
  const tag = element.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (element.isContentEditable) return true;
  return Boolean(element.closest?.("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']"));
}

export function keyClipboardShortcut(
  event: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "key" | "target">,
): "copy" | "paste" | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || isTextEditingTarget(event.target)) return null;
  if (event.key.toLowerCase() === "c" && !event.shiftKey) return "copy";
  if (event.key.toLowerCase() === "v" && !event.shiftKey) return "paste";
  return null;
}

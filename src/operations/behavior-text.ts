// Behaviors as text (ADR 0020): Copy writes the chosen behaviors, with their
// names and descriptions, as one JSON text; Paste (the `paste_behaviors`
// operation) reads it back. Each keeps the slot it was copied from, so a paste
// can point the copied behaviors that use one another at their new slots. Copy
// changes nothing, so it is not an operation. Pure.

import { BEHAVIOR_KINDS, type BehaviorKind } from "../model/behavior-labels";
import { behaviorFits } from "../model/clip";
import type { AnyBehavior } from "./behavior-slots";

/** One copied behavior: its kind, value and label, and the slot it was copied
 *  from (absent in a text copied before slots travelled). */
export type CopiedBehavior = AnyBehavior & { name: string; description: string; slot?: number };

// The app's former name: a format already copied and pasted, never renamed.
export const BEHAVIORS_MARK = "rynkbench.behaviors";

export function behaviorsAsText(items: readonly CopiedBehavior[]): string {
  return JSON.stringify({ format: BEHAVIORS_MARK, version: 1, items }, null, 2);
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The behaviors a text holds, or why it holds none. */
export function behaviorsFromText(text: string): CopiedBehavior[] | string {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return "The clipboard holds no behaviors";
  }
  if (!isObject(raw) || raw.format !== BEHAVIORS_MARK || !Array.isArray(raw.items)) return "The clipboard holds no behaviors";
  const items: CopiedBehavior[] = [];
  for (const item of raw.items) {
    if (!isObject(item) || !BEHAVIOR_KINDS.includes(item.kind as BehaviorKind) || !behaviorFits(item.kind as BehaviorKind, item.value)) {
      return "A copied behavior could not be read";
    }
    const slot = Number.isInteger(item.slot) && (item.slot as number) >= 0 ? { slot: item.slot as number } : {};
    items.push({
      kind: item.kind,
      value: item.value,
      name: typeof item.name === "string" ? item.name : "",
      description: typeof item.description === "string" ? item.description : "",
      ...slot,
    } as CopiedBehavior);
  }
  return items.length > 0 ? items : "The clipboard holds no behaviors";
}

// Behavior and combo labels against what a keyboard holds (ADR 0020, 0048): a
// label on a slot the keyboard holds nothing in is dropped (another tool cleared it). Pure.

import { withoutEmptySlots, type BehaviorLabels } from "../model/behavior-labels";
import { comboIsEmpty } from "../model/combos";
import { slotsOf } from "../operations";
import type { KeyboardImage } from "../sync";

export function labelsFor(labels: BehaviorLabels, image: KeyboardImage): BehaviorLabels {
  return withoutEmptySlots(labels, (kind, slot) =>
    kind === "combos" ? image.combos[slot] !== undefined && !comboIsEmpty(image.combos[slot]) : Boolean(slotsOf(image, kind)?.[slot]),
  );
}

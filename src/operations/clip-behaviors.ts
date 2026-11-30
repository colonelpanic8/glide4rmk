// The behaviors copied keys use, and how they travel (ADR 0042, 0043). Copy
// takes every tap pattern, macro and profile the keys name, and what those name
// in turn. Paste reuses one the layout already holds unchanged (the slot it was
// copied from first, so a paste into its own layout points at the same
// behaviors) and copies the others into free slots, then points every
// reference at where it landed, with the domain's slot mappers. A copied
// profile brings its hold-trigger positions. All or nothing. Pure.

import type { KeyAction, MacroOp, Morse } from "../vendor/rynk-wasm/rynk_wasm";
import { mapKeyActionSlots, mapMacroSlots, mapMorseSlots, type SlotChange, type SlotRefKind } from "../domain";
import { labelAt, type BehaviorLabels } from "../model/behavior-labels";
import type { ClipBehavior } from "../model/clip";
import { sameValue } from "../model/deep-equal";
import type { KeyboardImage } from "../sync/image";
import { behaviorName, placed, type AnyBehavior } from "./behaviors";
import { freeSlot, KIND_WORD, slotsOf, valueOf } from "./behavior-slots";
import type { OperationFacts } from "./types";

type ClipKind = ClipBehavior["kind"];

const KIND_OF: Record<SlotRefKind, ClipKind> = { macro: "macros", morse: "morse", profile: "profiles" };
const REF_OF: Record<ClipKind, SlotRefKind> = { macros: "macro", morse: "morse", profiles: "profile" };

const refKey = (kind: SlotRefKind, slot: number) => `${kind}:${slot}`;
const keyOf = (item: ClipBehavior) => refKey(REF_OF[item.kind], item.slot);

/** The slots a behavior's value names. */
function refsIn(kind: ClipKind, value: unknown): [SlotRefKind, number][] {
  const found: [SlotRefKind, number][] = [];
  const record: SlotChange = (ref, slot) => {
    found.push([ref, slot]);
    return slot;
  };
  if (kind === "macros") mapMacroSlots(value as MacroOp[], record);
  if (kind === "morse") mapMorseSlots(value as Morse, record);
  return found;
}

/** A behavior's value with the slots it names passed through `change`. */
function mapped(item: ClipBehavior, change: SlotChange): unknown {
  if (item.kind === "macros") return mapMacroSlots(item.value as MacroOp[], change);
  if (item.kind === "morse") return mapMorseSlots(item.value as Morse, change);
  return item.value;
}

/** A profile's hold-trigger positions, as matrix places. */
function positionsOf(image: KeyboardImage, slot: number): { row: number; col: number }[] {
  return (image.holdTriggerPositions ?? []).filter((position) => position.profile === slot).map(({ row, col }) => ({ row, col }));
}

const placesText = (places: readonly { row: number; col: number }[]) => places.map(({ row, col }) => `${row},${col}`).sort().join(" ");

/** Every behavior these actions use, and what those use in turn, in the order found. */
export function usedBehaviors(image: KeyboardImage, labels: BehaviorLabels, actions: readonly KeyAction[]): ClipBehavior[] {
  const queue: [SlotRefKind, number][] = [];
  for (const action of actions) {
    mapKeyActionSlots(action, (ref, slot) => {
      queue.push([ref, slot]);
      return slot;
    });
  }
  const seen = new Set<string>();
  const found: ClipBehavior[] = [];
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [ref, slot] = next;
    if (seen.has(refKey(ref, slot))) continue;
    seen.add(refKey(ref, slot));
    const kind = KIND_OF[ref];
    const value = valueOf(image, kind, slot);
    if (!value) continue;
    found.push({
      kind,
      slot,
      value,
      name: behaviorName(image, labels, { kind, slot }),
      description: labelAt(labels, kind, slot)?.description ?? "",
      ...(kind === "profiles" ? { positions: positionsOf(image, slot) } : {}),
    });
    queue.push(...refsIn(kind, value));
  }
  return found;
}

export interface Carried {
  image: KeyboardImage;
  labels: BehaviorLabels;
  /** Where a reference to a copied behavior points now. */
  change: SlotChange;
  /** How many were copied into new slots, and how many reused. */
  copied: number;
  reused: number;
}

/** The image with the copied behaviors reused or placed, or why they do not fit.
 *  `positions`: whether a copied profile's hold-trigger positions mean the same
 *  keys here (the same board). */
export function carried(image: KeyboardImage, facts: OperationFacts, items: readonly ClipBehavior[], positions: boolean): Carried | string {
  const decided = new Map<string, number>();
  const fresh: { item: ClipBehavior; slot: number }[] = [];
  const taken: Record<ClipKind, Set<number>> = { macros: new Set(), morse: new Set(), profiles: new Set() };
  const inClip = new Set(items.map(keyOf));
  const change: SlotChange = (kind, slot) => decided.get(refKey(kind, slot)) ?? slot;

  const identical = (item: ClipBehavior, value: unknown): number | undefined => {
    const slots = slotsOf(image, item.kind) ?? [];
    const wanted = placesText(item.positions ?? []);
    return [item.slot, ...slots.keys()].find(
      (slot) =>
        slots[slot] !== null &&
        slots[slot] !== undefined &&
        !taken[item.kind].has(slot) &&
        sameValue(slots[slot], value) &&
        (item.kind !== "profiles" || !positions || placesText(positionsOf(image, slot)) === wanted),
    );
  };
  const newSlot = (item: ClipBehavior): number | string => {
    const slot = freeSlot(image, item.kind, facts, taken[item.kind]);
    if (slot === null) return `no free ${KIND_WORD[item.kind]} slot for ${item.name || `a ${KIND_WORD[item.kind]}`}`;
    taken[item.kind].add(slot);
    fresh.push({ item, slot });
    decided.set(keyOf(item), slot);
    return slot;
  };
  const decide = (item: ClipBehavior): string | undefined => {
    const reuse = identical(item, mapped(item, change));
    if (reuse !== undefined) decided.set(keyOf(item), reuse);
    else {
      const slot = newSlot(item);
      if (typeof slot === "string") return slot;
    }
    return undefined;
  };

  // Profiles name nothing; macros may name macros, so each waits for those it
  // names (macros that name one another in a circle are copied together); tap
  // patterns name macros only.
  for (const item of items.filter((each) => each.kind === "profiles")) {
    const problem = decide(item);
    if (problem) return problem;
  }
  let waiting = items.filter((each) => each.kind === "macros");
  for (let progress = true; progress && waiting.length > 0; ) {
    progress = false;
    for (const item of waiting) {
      const needs = refsIn(item.kind, item.value).filter(([ref, slot]) => inClip.has(refKey(ref, slot)) && refKey(ref, slot) !== keyOf(item));
      if (!needs.every(([ref, slot]) => decided.has(refKey(ref, slot)))) continue;
      if (refsIn(item.kind, item.value).some(([ref, slot]) => refKey(ref, slot) === keyOf(item))) continue;
      const problem = decide(item);
      if (problem) return problem;
      progress = true;
    }
    waiting = waiting.filter((item) => !decided.has(keyOf(item)));
  }
  for (const item of waiting) {
    const slot = newSlot(item);
    if (typeof slot === "string") return slot;
  }
  for (const item of items.filter((each) => each.kind === "morse")) {
    const problem = decide(item);
    if (problem) return problem;
  }

  let next = image;
  let labels = facts.labels;
  for (const { item, slot } of fresh) {
    const after = placed(next, labels, facts, { kind: item.kind, value: mapped(item, change) } as AnyBehavior, slot, item.name, item.description);
    if (typeof after === "string") return after.charAt(0).toLowerCase() + after.slice(1);
    ({ image: next, labels } = after);
    if (item.kind === "profiles" && positions && next.holdTriggerPositions && item.positions?.length) {
      next = { ...next, holdTriggerPositions: [...next.holdTriggerPositions, ...item.positions.map(({ row, col }) => ({ profile: slot, row, col }))] };
    }
  }
  return { image: next, labels, change, copied: fresh.length, reused: items.length - fresh.length };
}

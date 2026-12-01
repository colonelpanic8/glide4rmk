// Behavior operations (ADR 0020): create, set, rename, duplicate, delete,
// delete the unused, paste. Each changes the image and, where names go with
// the slot, the labels, as one change. Pure.

import {
  attributedEdges,
  behaviorUse,
  buildGraph,
  mapForkSlots,
  mapMacroSlots,
  mapMorseSlots,
  slotRef,
  type BehaviorUse,
  type SlotChange,
} from "../domain";
import { BEHAVIOR_KINDS, freeName, labelAt, namesOf, withLabel, type BehaviorKind, type BehaviorLabels } from "../model/behavior-labels";
import type { KeyboardImage } from "../sync/image";
import { guardInputOf } from "./guard-input";
import { behaviorsFromText, type CopiedBehavior } from "./behavior-text";
import {
  freeSlot,
  KIND_WORD,
  profileName,
  slotsOf,
  valueOf,
  withSlot,
  type AnyBehavior,
  type BehaviorValue,
} from "./behavior-slots";
import { HOLD_TRIGGERS_FIELD, withProfileHoldTriggers } from "./hold-triggers";
import { failed, type InputField, type Operation, type OperationFacts, type OperationResult } from "./types";

/** One behavior slot. */
export interface BehaviorPlace {
  kind: BehaviorKind;
  slot: number;
}

const KIND_FIELD: InputField = { name: "kind", kind: "choice", values: BEHAVIOR_KINDS, description: "Which kind: macros, morse (tap patterns), forks or profiles." };
const SLOT_FIELD: InputField = { name: "slot", kind: "integer", min: 0, description: "The behavior's slot number, which keys refer to." };

const done = (image: KeyboardImage, labels: BehaviorLabels): OperationResult => ({ ok: true, image, labels });

/** A behavior's name: a profile's is the keyboard's, the others' the label's. */
export function behaviorName(image: KeyboardImage, labels: BehaviorLabels, { kind, slot }: BehaviorPlace): string {
  return kind === "profiles" ? profileName(image, slot) : (labelAt(labels, kind, slot)?.name ?? "");
}

/** Every name a kind's behaviors have now. */
function takenNames(image: KeyboardImage, labels: BehaviorLabels, kind: BehaviorKind): string[] {
  if (kind !== "profiles") return namesOf(labels, kind);
  return (image.morseProfiles ?? []).flatMap((entry) => (entry ? [entry.name] : []));
}

/** Puts a behavior in a slot with its name and description, the name made free among its kind. */
export function placed(
  image: KeyboardImage,
  labels: BehaviorLabels,
  facts: OperationFacts,
  { kind, value }: AnyBehavior,
  slot: number,
  name: string,
  description: string,
): { image: KeyboardImage; labels: BehaviorLabels } | string {
  const free = name.trim() ? freeName(name, takenNames(image, labels, kind)) : kind === "profiles" ? freeName(`Profile ${slot}`, takenNames(image, labels, kind)) : "";
  const next = withSlot(image, kind, slot, value, facts, free);
  if (typeof next === "string") return next;
  return { image: next, labels: withLabel(labels, kind, slot, { name: kind === "profiles" ? "" : free, description }) };
}

/** The image with a profile's hold-trigger keys when they are given; any other kind refuses them. */
function withKeys(image: KeyboardImage, kind: BehaviorKind, slot: number, keys: readonly unknown[] | undefined, facts: OperationFacts): KeyboardImage | string {
  if (keys === undefined) return image;
  if (kind !== "profiles") return `Only a profile has keys that make it a hold`;
  return withProfileHoldTriggers(image, slot, keys, facts);
}

/** What add_behavior and update_behavior take besides the behavior. */
type Extras = { name?: string; description?: string; holdTriggers?: unknown[] };

export const createBehavior: Operation<AnyBehavior & Extras> = {
  name: "add_behavior",
  description: "Adds a behavior in the first free slot of its kind, with a name and a description.",
  inputs: [
    KIND_FIELD,
    { name: "value", kind: "value", description: "What the slot holds: a macro's steps, a tap pattern, a fork or a profile's timing." },
    { name: "name", kind: "string", optional: true, description: "Its name; a taken name gets a number." },
    { name: "description", kind: "string", optional: true, description: "What it is for." },
    HOLD_TRIGGERS_FIELD,
  ],
  run(image, input, facts) {
    const slot = freeSlot(image, input.kind, facts);
    if (slot === null) return failed(`Every ${KIND_WORD[input.kind]} slot is in use`);
    const next = placed(image, facts.labels, facts, input, slot, input.name ?? "", input.description ?? "");
    if (typeof next === "string") return failed(next);
    const keyed = withKeys(next.image, input.kind, slot, input.holdTriggers, facts);
    return typeof keyed === "string" ? failed(keyed) : done(keyed, next.labels);
  },
};

/** The labels (and a profile's name) after giving a filled slot a name and, optionally, a description. */
function relabeled(
  image: KeyboardImage,
  labels: BehaviorLabels,
  facts: OperationFacts,
  { kind, slot }: BehaviorPlace,
  name: string,
  description?: string,
): { image: KeyboardImage; labels: BehaviorLabels } | string {
  const value = valueOf(image, kind, slot);
  if (!value) return `There is no ${KIND_WORD[kind]} ${slot}`;
  const wanted = name.trim();
  const own = behaviorName(image, labels, { kind, slot }).toLowerCase();
  const others = takenNames(image, labels, kind).filter((taken) => taken.toLowerCase() !== own);
  if (wanted && others.some((taken) => taken.toLowerCase() === wanted.toLowerCase())) return `Another ${KIND_WORD[kind]} is called ${wanted}`;
  const kept = description ?? labelAt(labels, kind, slot)?.description ?? "";
  const next = kind === "profiles" ? withSlot(image, kind, slot, value, facts, wanted) : image;
  if (typeof next === "string") return next;
  return { image: next, labels: withLabel(labels, kind, slot, { name: kind === "profiles" ? "" : wanted, description: kept }) };
}

const NAME_FIELD: InputField = { name: "name", kind: "string", description: "Its name, unique within its kind; empty shows the kind and number (a profile needs one)." };
const DESCRIPTION_FIELD: InputField = { name: "description", kind: "string", optional: true, description: "What it is for; left out keeps the one it has." };

export const setBehavior: Operation<AnyBehavior & Extras & { slot: number }> = {
  name: "update_behavior",
  description: "Sets what one behavior slot holds, and its name and description when given (an editor's Apply).",
  inputs: [
    KIND_FIELD,
    SLOT_FIELD,
    { name: "value", kind: "value", description: "What the slot holds." },
    { ...NAME_FIELD, optional: true, description: "Its name; left out keeps the one it has." },
    DESCRIPTION_FIELD,
    HOLD_TRIGGERS_FIELD,
  ],
  run(image, { kind, slot, value, name, description, holdTriggers }, facts) {
    const current = kind === "profiles" ? profileName(image, slot) || freeName(`Profile ${slot}`, takenNames(image, facts.labels, kind)) : "";
    const slotted = withSlot(image, kind, slot, value, facts, kind === "profiles" && name?.trim() ? name : current);
    if (typeof slotted === "string") return failed(slotted);
    const set = withKeys(slotted, kind, slot, holdTriggers, facts);
    if (typeof set === "string") return failed(set);
    if (name === undefined && description === undefined) return { ok: true, image: set };
    const next = relabeled(set, facts.labels, facts, { kind, slot }, name ?? behaviorName(set, facts.labels, { kind, slot }), description);
    return typeof next === "string" ? failed(next) : done(next.image, next.labels);
  },
};

export const renameBehavior: Operation<BehaviorPlace & { name: string; description?: string }> = {
  name: "rename_behavior",
  description: "Gives a behavior a name (unique within its kind) and, optionally, a description.",
  inputs: [KIND_FIELD, SLOT_FIELD, NAME_FIELD, DESCRIPTION_FIELD],
  run(image, { kind, slot, name, description }, facts) {
    const next = relabeled(image, facts.labels, facts, { kind, slot }, name, description);
    return typeof next === "string" ? failed(next) : done(next.image, next.labels);
  },
};

/** Clears slots and their labels; nothing when a slot is empty already. */
function cleared(image: KeyboardImage, labels: BehaviorLabels, facts: OperationFacts, places: readonly BehaviorPlace[]): OperationResult {
  let next = image;
  let nextLabels = labels;
  for (const { kind, slot } of places) {
    const after = withSlot(next, kind, slot, null, facts);
    if (typeof after === "string") return failed(after);
    next = after;
    nextLabels = withLabel(nextLabels, kind, slot, null);
  }
  return done(next, nextLabels);
}

export const deleteBehavior: Operation<BehaviorPlace> = {
  name: "delete_behavior",
  description: "Empties a behavior's slot and forgets its name; what used it then does nothing.",
  inputs: [KIND_FIELD, SLOT_FIELD],
  run(image, place, facts) {
    if (!valueOf(image, place.kind, place.slot)) return failed(`There is no ${KIND_WORD[place.kind]} ${place.slot}`);
    return cleared(image, facts.labels, facts, [place]);
  },
};

const REF_KIND = { macros: "macro", morse: "morse", profiles: "profile" } as const;

/** How every filled slot is used, by `kind:slot`. Forks apply everywhere, so they count as used. */
export function behaviorUses(image: KeyboardImage, cols: number): Map<string, BehaviorUse> {
  const graph = buildGraph(guardInputOf(image, cols).source);
  const attributed = attributedEdges(graph);
  const uses = new Map<string, BehaviorUse>();
  for (const kind of BEHAVIOR_KINDS) {
    (slotsOf(image, kind) ?? []).forEach((value, slot) => {
      if (!value) return;
      const use = kind === "forks" ? "used" : behaviorUse(graph, attributed, slotRef(REF_KIND[kind], slot), image.morse.length);
      uses.set(`${kind}:${slot}`, use);
    });
  }
  return uses;
}

export const deleteUnusedBehaviors: Operation<{ items?: readonly BehaviorPlace[] }> = {
  name: "delete_unused_behaviors",
  description: "Deletes every behavior nothing uses (or only those of `items`), including those only unused ones use.",
  inputs: [{ name: "items", kind: "value", list: true, optional: true, description: "Only these ({ kind, slot }); the used ones among them stay." }],
  run(image, { items }, facts) {
    const uses = behaviorUses(image, facts.cols);
    const wanted = items ? new Set(items.map(({ kind, slot }) => `${kind}:${slot}`)) : null;
    const places = [...uses.entries()]
      .filter(([key, use]) => use !== "used" && (!wanted || wanted.has(key)))
      .map(([key]) => {
        const [kind, slot] = key.split(":");
        return { kind: kind as BehaviorKind, slot: Number(slot) };
      });
    return places.length === 0 ? { ok: true, image } : cleared(image, facts.labels, facts, places);
  },
};

/** The slot each copied behavior lands in, in order, or why they do not all fit. */
function pastedSlots(image: KeyboardImage, items: readonly CopiedBehavior[], facts: OperationFacts): number[] | string {
  const taken = new Map<BehaviorKind, Set<number>>(BEHAVIOR_KINDS.map((kind) => [kind, new Set<number>()]));
  const slots: number[] = [];
  for (const item of items) {
    const slot = freeSlot(image, item.kind, facts, taken.get(item.kind));
    if (slot === null) return `No free ${KIND_WORD[item.kind]} slot for ${item.name || `a ${KIND_WORD[item.kind]}`}`;
    taken.get(item.kind)?.add(slot);
    slots.push(slot);
  }
  return slots;
}

/** Points a reference to a copied behavior at the slot its copy lands in; any other reference stays. */
function movedTo(items: readonly CopiedBehavior[], slots: readonly number[]): SlotChange {
  const moved = new Map<string, number>();
  items.forEach((item, i) => {
    if (item.kind === "forks" || item.slot === undefined) return;
    const key = `${REF_KIND[item.kind]}:${item.slot}`;
    if (!moved.has(key)) moved.set(key, slots[i]);
  });
  return (kind, index) => moved.get(`${kind}:${index}`) ?? index;
}

/** A copied behavior's value with the slots it names passed through `change`. */
function remapped(item: CopiedBehavior, change: SlotChange): AnyBehavior {
  switch (item.kind) {
    case "macros":
      return { kind: item.kind, value: mapMacroSlots(item.value, change) };
    case "morse":
      return { kind: item.kind, value: mapMorseSlots(item.value, change) };
    case "forks":
      return { kind: item.kind, value: mapForkSlots(item.value, change) };
    case "profiles":
      return item;
  }
}

export const pasteBehaviors: Operation<{ text: string }> = {
  name: "paste_behaviors",
  description:
    "Adds copied behaviors, each in a free slot of its kind under a free name, those that use one another pointed at the new slots; nothing when they do not all fit.",
  inputs: [{ name: "text", kind: "string", description: "Behaviors as Copy writes them." }],
  run(image, { text }, facts) {
    const items = behaviorsFromText(text);
    if (typeof items === "string") return failed(items);
    const slots = pastedSlots(image, items, facts);
    if (typeof slots === "string") return failed(slots);
    const change = movedTo(items, slots);
    let next = image;
    let labels = facts.labels;
    for (const [i, item] of items.entries()) {
      const after = placed(next, labels, facts, remapped(item, change), slots[i], item.name, item.description);
      if (typeof after === "string") return failed(after);
      ({ image: next, labels } = after);
    }
    return done(next, labels);
  },
};

export type { AnyBehavior, BehaviorValue };

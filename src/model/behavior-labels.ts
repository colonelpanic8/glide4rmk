// Behavior labels (ADR 0020): a name and a description for a behavior slot.
// RMK stores numbered slots and keeps no names (a tap-hold profile's name is
// the keyboard's own), so labels live beside what you want, per kind and slot,
// and go wherever the slot's value goes. A combo's name is a label too (ADR
// 0048), on the slot its card shows. Pure.

/** The kinds the Behavior Library lists: what RMK stores as numbered slots. */
export type BehaviorKind = "macros" | "morse" | "forks" | "profiles";

export const BEHAVIOR_KINDS: readonly BehaviorKind[] = ["macros", "morse", "forks", "profiles"];

/** What has labels: the behaviors, and combos (a name only). */
export type LabelKind = BehaviorKind | "combos";

export const LABEL_KINDS: readonly LabelKind[] = [...BEHAVIOR_KINDS, "combos"];

export interface BehaviorLabel {
  /** Empty: the behavior shows its kind and number. A profile's name is not here. */
  name: string;
  description: string;
}

export type BehaviorLabels = Readonly<Record<LabelKind, Readonly<Record<number, BehaviorLabel>>>>;

export const noLabels = (): BehaviorLabels => ({ macros: {}, morse: {}, forks: {}, profiles: {}, combos: {} });

export function labelAt(labels: BehaviorLabels, kind: LabelKind, slot: number): BehaviorLabel | undefined {
  return labels[kind]?.[slot];
}

/** A combo as the app names it: its name, else C and its slot ("C3"). */
export function comboTitle(labels: BehaviorLabels, slot: number): string {
  return labelAt(labels, "combos", slot)?.name || `C${slot}`;
}

/** Whether a combo's title is the made-up one, C and a number: no name to keep. */
export const isMadeUpComboTitle = (title: string): boolean => /^C\d+$/.test(title.trim());

/** The labels with one slot's label set; an empty label (or null) removes it. */
export function withLabel(labels: BehaviorLabels, kind: LabelKind, slot: number, label: BehaviorLabel | null): BehaviorLabels {
  const name = label?.name.trim() ?? "";
  const description = label?.description.trim() ?? "";
  const table: Record<number, BehaviorLabel> = { ...(labels[kind] ?? {}) };
  if (name || description) table[slot] = { name, description };
  else delete table[slot];
  return { ...labels, [kind]: table };
}

/** The names a kind's labels hold, for finding a free one. */
export function namesOf(labels: BehaviorLabels, kind: LabelKind): string[] {
  return Object.values(labels[kind] ?? {}).map((label) => label.name).filter(Boolean);
}

/** `wanted`, or `wanted 2`, `wanted 3` … the first that no name in `taken` has (any case). */
export function freeName(wanted: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((name) => name.toLowerCase()));
  const stem = wanted.trim();
  if (!stem || !used.has(stem.toLowerCase())) return stem;
  const base = stem.replace(/ \d+$/, "");
  for (let n = 2; ; n += 1) if (!used.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/** The labels without those on slots `isFilled` says are empty: what a read keeps. */
export function withoutEmptySlots(labels: BehaviorLabels, isFilled: (kind: LabelKind, slot: number) => boolean): BehaviorLabels {
  let next = labels;
  for (const kind of LABEL_KINDS) {
    for (const slot of Object.keys(labels[kind] ?? {}).map(Number)) if (!isFilled(kind, slot)) next = withLabel(next, kind, slot, null);
  }
  return next;
}

/** Labels as kept in the browser (JSON). */
export const labelsToText = (labels: BehaviorLabels): string => JSON.stringify(labels);

/** Labels read back from the browser; anything unreadable is left out. */
export function labelsFromText(text: string | null): BehaviorLabels {
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
  }
  let labels = noLabels();
  if (typeof raw !== "object" || raw === null) return labels;
  for (const kind of LABEL_KINDS) {
    const table = (raw as Record<string, unknown>)[kind];
    if (typeof table !== "object" || table === null) continue;
    for (const [slot, value] of Object.entries(table)) {
      const { name, description } = (value ?? {}) as Partial<BehaviorLabel>;
      if (!/^\d+$/.test(slot) || (typeof name !== "string" && typeof description !== "string")) continue;
      labels = withLabel(labels, kind, Number(slot), {
        name: typeof name === "string" ? name : "",
        description: typeof description === "string" ? description : "",
      });
    }
  }
  return labels;
}

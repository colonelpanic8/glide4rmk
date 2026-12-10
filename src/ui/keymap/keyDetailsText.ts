// The Friendly tab of Key details (ADR 0041), as GLIDE's: the key's report in
// sentences, in sections that are left out when empty. Markdown, so Copy gives
// text that reads the same in a note or a support message; the window shows the
// same sections formatted. Pure: words come from the caller.

import type { Action, KeyAction } from "../../model/action-types";
import { keyLightOf } from "../../model/lighting/key-light";
import { rgbToHex } from "../../model/lighting/color";
import type { KeyReport } from "../../workbench/key-report";
import type { TermId } from "../terms";
import { morseProfileSummary } from "../morse-profile";

export interface DetailsWords {
  term: (id: TermId) => string;
  /** One of a library kind ("Tap pattern", "Fork"), in the voice shown. */
  kind: (kind: "morse" | "macros" | "forks" | "profiles") => string;
  describe: (action: KeyAction) => string;
  describeAction: (action: Action) => string;
  layer: (layer: number) => string;
  /** A key by its place: its address, else row and column. */
  where: (row: number, col: number) => string;
}

export interface DetailsSection {
  title: string | null;
  lines: string[];
}

const MAX_LISTED = 8;

function listed(lines: string[]): string[] {
  return lines.length > MAX_LISTED ? [...lines.slice(0, MAX_LISTED), `and ${lines.length - MAX_LISTED} more`] : lines;
}

function slotLines(report: KeyReport, words: DetailsWords): string[] {
  const slots = report.slots;
  if (slots.kind !== "slots") return [];
  const parts: Array<[TermId, Action | null]> = [
    ["slot.tap", slots.tap],
    ["slot.hold", slots.hold],
    ["slot.doubleTap", slots.doubleTap],
  ];
  const shown = parts.filter((part): part is [TermId, Action] => part[1] !== null);
  return shown.length > 1 ? shown.map(([id, action]) => `${words.term(id)}: ${words.describeAction(action)}`) : [];
}

function behaviorLine(used: KeyReport["behaviors"][number], words: DetailsWords): string {
  const kind = words.kind(used.kind === "morse" ? "morse" : used.kind === "macro" ? "macros" : used.kind === "fork" ? "forks" : "profiles");
  const own = used.name ?? `${kind} ${used.index}`;
  const named = used.name ? `${kind} ${own}` : own;
  if (used.kind === "fork") return `${named}: ${words.describe(used.fork.positive_output)} when its condition holds`;
  if (used.kind === "profile" && used.profile) return `${named}: ${morseProfileSummary(used.profile)}`;
  return named;
}

function lightLine(report: KeyReport, words: DetailsWords): string | null {
  if (!report.light) return null;
  const light = keyLightOf(report.light.effect);
  if (light.kind === "off") return words.term("keyLight.off");
  if (light.kind === "color") return `${rgbToHex(light.color).toUpperCase()}${light.effect === "Solid" ? "" : ` · ${light.effect}`}`;
  return null;
}

export function keyDetailsSections(report: KeyReport, words: DetailsWords): DetailsSection[] {
  const head = `${report.layer.name} · ${words.where(report.row, report.col)}`;
  const sections: DetailsSection[] = [{ title: null, lines: [`**${head}**: ${words.describe(report.action)}`, ...slotLines(report, words)] }];
  const add = (title: TermId, lines: Array<string | null>) => {
    const kept = lines.filter((line): line is string => line !== null);
    if (kept.length) sections.push({ title: words.term(title), lines: listed(kept) });
  };
  add("details.uses", report.behaviors.map((used) => behaviorLine(used, words)));
  add(
    "section.combos",
    report.combos.map(({ combo }) => {
      const keys = "Positions" in combo ? combo.Positions.positions.map((at) => words.where(at.row, at.col)) : combo.Actions.actions.map(words.describe);
      const output = "Positions" in combo ? combo.Positions.output : combo.Actions.output;
      return `${keys.join(" + ")} → ${words.describe(output)}`;
    }),
  );
  add(
    "details.reachedFrom",
    report.reachedFrom.map((from) => ("combo" in from ? `${words.term("section.combos")} ${from.combo}` : `${words.layer(from.layer)}, ${words.where(from.row, from.col)} — ${words.describe(from.action)}`)),
  );
  add("details.light", [lightLine(report, words)]);
  return sections;
}

/** The sections as Markdown: what Copy gives on the Friendly tab. */
export function sectionsMarkdown(sections: readonly DetailsSection[]): string {
  return sections.map((section) => [...(section.title ? [`## ${section.title}`] : []), ...section.lines.map((line, i) => (section.title || i > 0 ? `- ${line}` : line))].join("\n")).join("\n\n");
}

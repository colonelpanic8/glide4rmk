// The Friendly tab of Layer, Combo and Behavior details (ADR 0041, todo 25):
// each report in sentences, in sections omitted when empty, formatted as
// Markdown on Copy via sectionsMarkdown. Pure: words and OS come from the caller.

import type { ComboDefinition, MorseProfile, StateBits } from "../../model/action-types";
import { anyStateBits } from "../../model/fork-draft";
import type { MacroStep } from "../../model/macros";
import { morsePatternGlyph, patternElements } from "../../model/morse";
import type { BehaviorReport, ComboReport, LayerReport, ReportSite } from "../../workbench/row-reports";
import { behaviorLine, listed, type DetailsSection, type DetailsWords } from "../keymap/keyDetailsText";
import { modifierText } from "../keyface/modifiers";
import { anyModifier } from "../labels";
import { modeLabel, morseProfileSummary } from "../morse-profile";
import type { Os } from "../preferences";
import type { TermId } from "../terms";

export interface RowDetailsWords extends DetailsWords {
  os: Os;
}

const LED_NAMES: ReadonlyArray<readonly [keyof StateBits["leds"], string]> = [
  ["caps_lock", "Caps Lock"],
  ["num_lock", "Num Lock"],
  ["scroll_lock", "Scroll Lock"],
  ["compose", "Compose"],
  ["kana", "Kana"],
];

const MOUSE_NAMES: ReadonlyArray<readonly [keyof StateBits["mouse"], string]> = [
  ["button1", "Mouse 1"],
  ["button2", "Mouse 2"],
  ["button3", "Mouse 3"],
  ["button4", "Mouse 4"],
  ["button5", "Mouse 5"],
  ["button6", "Mouse 6"],
  ["button7", "Mouse 7"],
  ["button8", "Mouse 8"],
];

function stateBitsText(bits: StateBits, os: Os): string {
  const parts: string[] = [];
  const mods = modifierText(bits.modifiers, os);
  if (mods) parts.push(mods);
  for (const [key, label] of LED_NAMES) if (bits.leds[key]) parts.push(label);
  for (const [key, label] of MOUSE_NAMES) if (bits.mouse[key]) parts.push(label);
  return parts.join(", ");
}

function siteLine(site: ReportSite, words: RowDetailsWords): string {
  if (site.kind === "cell") return `${words.layer(site.layer)}, ${words.where(site.row, site.col)} — ${words.describe(site.action)}`;
  if (site.kind === "combo") return site.name ? `${site.name} (C${site.index})` : `C${site.index}`;
  if (site.kind === "fork") {
    const kind = words.kind("forks");
    return site.name ? `${kind} ${site.name}` : `${kind} ${site.index}`;
  }
  return site.label;
}

function comboSummary(combo: ComboDefinition, words: DetailsWords): string {
  const keys = "Positions" in combo ? combo.Positions.positions.map((at) => words.where(at.row, at.col)) : combo.Actions.actions.map(words.describe);
  const output = "Positions" in combo ? combo.Positions.output : combo.Actions.output;
  return `${keys.join(" + ")} → ${words.describe(output)}`;
}

function macroStepLine(step: MacroStep, words: DetailsWords): string {
  switch (step.kind) {
    case "text":
      return `Type ${JSON.stringify(step.text)}`;
    case "tap":
      return `Tap ${words.describeAction(step.action)}`;
    case "press":
      return `Hold ${words.describeAction(step.action)}`;
    case "release":
      return `Release ${words.describeAction(step.action)}`;
    case "delay":
      return `Wait ${step.ms} ms`;
    case "letGo":
      return "Wait for key release";
  }
}

function profileLines(profile: MorseProfile, words: DetailsWords): string[] {
  const lines: string[] = [];
  if (profile.mode !== undefined) lines.push(`${words.term("timing.mode")}: ${modeLabel(profile.mode)}`);
  if (profile.hold_timeout_ms !== undefined) lines.push(`${words.term("timing.hold")}: ${profile.hold_timeout_ms} ms`);
  if (profile.gap_timeout_ms !== undefined) lines.push(`${words.term("timing.gap")}: ${profile.gap_timeout_ms} ms`);
  if (profile.quick_tap_timeout_ms !== undefined) lines.push(`${words.term("timing.quickTap")}: ${profile.quick_tap_timeout_ms} ms`);
  if (profile.prior_idle_time_ms !== undefined) lines.push(`${words.term("timing.idle")}: ${profile.prior_idle_time_ms} ms`);
  if (profile.unilateral_tap === true) lines.push(`${words.term("timing.unilateral")}: on`);
  if (profile.opposite_hand_hold === true) lines.push(`${words.term("timing.oppositeHold")}: on`);
  if (profile.enable_flow_tap === true) lines.push(`${words.term("timing.flow")}: on`);
  if (profile.retro_tap === true) lines.push(`${words.term("timing.retro")}: on`);
  if (profile.hold_trigger_on_release === true) lines.push(`${words.term("timing.release")}: on`);
  return lines.length > 0 ? lines : [morseProfileSummary(profile)];
}

function pushSection(sections: DetailsSection[], title: TermId, lines: readonly string[], words: DetailsWords): void {
  if (lines.length > 0) sections.push({ title: words.term(title), lines: listed([...lines]) });
}

export function layerDetailsSections(report: LayerReport, words: RowDetailsWords): DetailsSection[] {
  const flags = [report.isDefault ? "default" : null, !report.reachable ? "unreachable" : null].filter(Boolean).join(", ");
  const head = `**${report.name}** · Layer ${report.index}${flags ? ` (${flags})` : ""}`;
  const counts = [
    `${report.boundKeys} bound key${report.boundKeys === 1 ? "" : "s"}`,
    report.transparentKeys > 0 ? `${report.transparentKeys} transparent` : null,
    report.lights > 0 ? `${report.lights} lit` : null,
  ].filter(Boolean);
  const sections: DetailsSection[] = [{ title: null, lines: [head, counts.join(" · ")] }];

  pushSection(
    sections,
    "details.reachedFrom",
    report.activators.map((site) => siteLine(site, words)),
    words,
  );
  pushSection(
    sections,
    "details.reachesLayers",
    report.layersReached.map((layer) => `${layer.name} (layer ${layer.index})`),
    words,
  );
  pushSection(
    sections,
    "details.uses",
    report.behaviors.map((used) => behaviorLine(used, words)),
    words,
  );
  pushSection(
    sections,
    "section.combos",
    report.combos.map(({ index, name, combo }) => `${name ? `${name} (C${index})` : `C${index}`}: ${comboSummary(combo, words)}`),
    words,
  );
  return sections;
}

export function comboDetailsSections(report: ComboReport, words: RowDetailsWords): DetailsSection[] {
  const slots = report.slots.map((slot) => `C${slot}`).join(", ");
  const title = report.name ? `**${report.name}** (${slots})` : `**${slots}**`;
  const intro = [`${title}: ${comboSummary(report.combo, words)}`];
  if (report.unboundTriggers > 0) {
    intro.push(`${report.unboundTriggers} trigger action${report.unboundTriggers === 1 ? " is" : "s are"} not bound on any layer.`);
  }
  const sections: DetailsSection[] = [{ title: null, lines: intro }];

  const triggers =
    report.match === "positions"
      ? report.positions.map((at) => words.where(at.row, at.col))
      : report.actions.map(words.describe);
  pushSection(sections, "details.comboTriggers", triggers, words);
  pushSection(sections, "details.comboOutput", [words.describe(report.output)], words);
  pushSection(
    sections,
    "details.comboLayers",
    [report.layers === null ? "All layers" : report.layers.map((layer) => `${layer.name} (layer ${layer.index})`).join(", ")],
    words,
  );
  if (report.timeoutMs !== null) pushSection(sections, "details.comboWindow", [`${report.timeoutMs} ms`], words);
  pushSection(
    sections,
    "details.reachesLayers",
    report.layersTarget.map((layer) => `${layer.name} (layer ${layer.index})`),
    words,
  );
  pushSection(
    sections,
    "details.uses",
    report.behaviors.map((used) => behaviorLine(used, words)),
    words,
  );
  return sections;
}

export function behaviorDetailsSections(report: BehaviorReport, words: RowDetailsWords): DetailsSection[] {
  const kindLabel = words.kind(report.kind);
  const head = report.name ? `**${report.name}** · ${kindLabel} ${report.index}` : `**${kindLabel} ${report.index}**`;
  const intro = [head];
  if (report.description) intro.push(report.description);
  if (report.kind === "forks") {
    intro.push(report.triggerBound ? "Applies wherever its trigger is pressed." : "Its trigger is not bound on any layer, so it cannot fire.");
  } else if (report.use === "unused") {
    intro.push(`Status: ${words.term("usage.notUsed")}.`);
  } else if (report.use === "only-by-unused") {
    intro.push(`Status: ${words.term("usage.onlyUnused")}.`);
  }
  const sections: DetailsSection[] = [{ title: null, lines: intro }];

  if (report.kind === "macros") {
    pushSection(
      sections,
      "details.macroOps",
      report.steps.length > 0 ? report.steps.map((step) => macroStepLine(step, words)) : [words.term("action.none")],
      words,
    );
  } else if (report.kind === "morse") {
    const actions = report.morse.actions.map(([pattern, action]) => {
      const elements = patternElements(pattern).join(", ");
      return `${morsePatternGlyph(pattern)}${elements ? ` (${elements})` : ""} → ${words.describeAction(action)}`;
    });
    pushSection(sections, "details.morseActions", actions.length > 0 ? actions : [words.term("action.none")], words);
    pushSection(sections, "morse.timing", profileLines(report.morse.profile, words), words);
  } else if (report.kind === "forks") {
    const lines = [
      `${words.term("fork.trigger")}: ${words.describe(report.fork.trigger)}`,
      `${words.term("fork.match")}: ${stateBitsText(report.fork.match_any, words.os) || "none"}`,
      ...(anyStateBits(report.fork.match_none) ? [`${words.term("fork.suppress")}: ${stateBitsText(report.fork.match_none, words.os)}`] : []),
      `${words.term("fork.positive")}: ${words.describe(report.fork.positive_output)}`,
      `${words.term("fork.negative")}: ${words.describe(report.fork.negative_output)}`,
      ...(anyModifier(report.fork.kept_modifiers) ? [`${words.term("fork.keep")}: ${modifierText(report.fork.kept_modifiers, words.os)}`] : []),
    ];
    sections.push({ title: kindLabel, lines });
  } else {
    pushSection(sections, "morse.timing", profileLines(report.profile, words), words);
    if (report.holdTriggers.length > 0) {
      pushSection(
        sections,
        "holdKeys.title",
        report.holdTriggers.map((pos) => words.where(pos.row, pos.col)),
        words,
      );
    }
  }

  pushSection(
    sections,
    "details.uses",
    report.refersTo.map((item) => {
      if (item.kind === "layer") return `${item.name} (layer ${item.index})`;
      const refKind = words.kind(item.behaviorKind);
      return item.name ? `${refKind} ${item.name}` : `${refKind} ${item.index}`;
    }),
    words,
  );
  pushSection(
    sections,
    "usage.usedBy",
    report.usedBy.map((site) => siteLine(site, words)),
    words,
  );
  return sections;
}

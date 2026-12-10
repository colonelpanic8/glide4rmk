// Layout-file fragments (the RMK voice) for layer, combo and behavior details,
// mirroring key-report-file.ts (ADR 0041, todo 25). Pieces are cut from the
// TOML file a save would write now; boards without layout files fall back to
// Rynk notation. Pure.

import { arrayEntries } from "../config/toml-fragment";
import type { KeyAction } from "../model/action-types";
import { rynkNotation } from "../model/rynk-notation";
import type { KeyboardImage } from "../sync";
import { behaviorEntry, comboEntry } from "./key-report-file";
import type { BehaviorReport, ComboReport, LayerReport } from "./row-reports";

function layerHeading(report: LayerReport): string {
  return `# ${report.name} · layer ${report.index}`;
}

/** Rynk's values for one layer, row by row, for boards without a layout file. */
export function layerAsRynk(report: LayerReport, keys: readonly KeyAction[], cols: number): string {
  const rows: string[] = [];
  const step = Math.max(1, cols);
  for (let start = 0; start < keys.length; start += step) {
    rows.push(keys.slice(start, start + step).map(rynkNotation).join(" "));
  }
  return [layerHeading(report), ...rows].join("\n");
}

/** A layer's `[[layer]]` table cut from a rendered layout file. */
export function layerFromFile(report: LayerReport, text: string, keys: readonly KeyAction[], cols: number): string {
  const piece = arrayEntries(text, "layer")[report.index];
  return piece ? [layerHeading(report), piece].join("\n") : layerAsRynk(report, keys, cols);
}

function comboHeading(report: ComboReport): string {
  const slots = report.slots.map((slot) => `C${slot}`).join(", ");
  return `# ${report.name ? `${report.name} (${slots})` : slots}`;
}

/** Rynk's value of a combo, for boards without a layout file. */
export function comboAsRynk(report: ComboReport): string {
  const lines = [comboHeading(report)];
  if (report.timeoutMs !== null) lines.push(`# combo_timeout_ms = ${report.timeoutMs}`);
  lines.push(rynkNotation(report.combo));
  return lines.join("\n");
}

/** A combo's `[[combo]]` table(s) cut from a rendered layout file. */
export function comboFromFile(report: ComboReport, text: string, want: Pick<KeyboardImage, "combos">): string {
  const pieces = report.slots
    .map((slot) => comboEntry(text, want, slot))
    .filter((piece): piece is string => piece !== null);
  return pieces.length > 0 ? [comboHeading(report), pieces.join("\n\n")].join("\n") : comboAsRynk(report);
}

function behaviorHeading(report: BehaviorReport): string {
  const kind = report.kind === "macros" ? "macro" : report.kind === "morse" ? "morse" : report.kind === "forks" ? "fork" : "profile";
  return `# ${report.name ? `${report.name} (${kind} ${report.index})` : `${kind} ${report.index}`}`;
}

/** Rynk's value of a behavior, for boards without a layout file. */
export function behaviorAsRynk(report: BehaviorReport): string {
  const value =
    report.kind === "macros"
      ? report.ops
      : report.kind === "morse"
        ? report.morse
        : report.kind === "forks"
          ? report.fork
          : report.profile;
  return [behaviorHeading(report), rynkNotation(value)].join("\n");
}

/** A behavior's table cut from a rendered layout file. */
export function behaviorFromFile(report: BehaviorReport, text: string, want: Pick<KeyboardImage, "forks">): string {
  const piece = behaviorEntry(text, want, report.kind, report.index, report.kind === "profiles" ? report.name : null);
  return piece ? [behaviorHeading(report), piece].join("\n") : behaviorAsRynk(report);
}

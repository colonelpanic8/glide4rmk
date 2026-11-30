// A key's report as the layout file writes it (the RMK voice of Key details,
// ADR 0041): the key's own token, then the tables it uses, cut from the file a
// save would write now. The renderer decides the text; this only picks pieces.

import { arrayEntries, keyToken, table } from "../config/toml-fragment";
import { comboIsEmpty } from "../model/combos";
import { forkIsEmpty } from "../model/slots";
import { rynkNotation } from "../model/rynk-notation";
import type { WorkbenchState } from "../model/workbench-state";
import type { KeyReport } from "./key-report";

/** The heading line: the layer by name, the cell and the board's address. */
function heading(report: KeyReport): string {
  return `# ${report.layer.name} · row ${report.row}, column ${report.col}${report.address ? ` · ${report.address}` : ""}`;
}

/** Rynk's value of the key, for a board whose layouts are not files. */
export function keyAsRynk(report: KeyReport): string {
  return [heading(report), rynkNotation(report.action)].join("\n");
}

/** The key cut from `text`, a rendered layout file of this state. Entries a
 *  file writes in slot order (tap patterns, macros) are found by slot; combos
 *  and forks, written without their empty slots, by their place among the
 *  filled ones. */
export function keyFromFile(report: KeyReport, text: string, state: Pick<WorkbenchState, "combos" | "forks">): string {
  const token = keyToken(text, report.layer.index, report.offset);
  const parts = [[heading(report), token ?? rynkNotation(report.action)].join("\n")];
  const filled = <T>(items: readonly T[], empty: (item: T) => boolean, index: number) =>
    items.slice(0, index).filter((item) => !empty(item)).length;
  for (const used of report.behaviors) {
    const piece =
      used.kind === "profile"
        ? used.name && table(text, `behavior.morse.profiles.${used.name}`)
        : used.kind === "morse"
          ? arrayEntries(text, "morse")[used.index]
          : used.kind === "macro"
            ? arrayEntries(text, "macro")[used.index]
            : arrayEntries(text, "fork")[filled(state.forks, forkIsEmpty, used.index)];
    if (piece) parts.push(piece);
  }
  const combos = arrayEntries(text, "combo");
  for (const { index } of report.combos) {
    const piece = combos[filled(state.combos, comboIsEmpty, index)];
    if (piece) parts.push(piece);
  }
  return parts.join("\n\n");
}

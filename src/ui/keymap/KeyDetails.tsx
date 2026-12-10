// Key details (ADR 0041), GLIDE's "Show details": everything about one key on
// one layer, read-only, to read or copy for support or a note. Three views:
// Friendly (the report in sentences, Markdown on Copy), RMK (the key and what
// it uses as the layout file writes them, or Rynk's value where the board has
// no file) and JSON (the report with the wire values). It opens in the voice
// the app speaks. Copy puts the view on the system clipboard, which is not the
// key clipboard.

import { useMemo } from "react";
import type { KeyView } from "../../model/keyboard";
import { buildKeyReport, keyReportJson } from "../../workbench/key-report";
import { keyAsRynk, keyFromFile } from "../../workbench/key-report-file";
import { LIBRARY_KINDS } from "../behaviors/library";
import { DetailsDialog } from "../details/DetailsDialog";
import { useWorkbench } from "../state";
import { termFor, useTerms, useWording } from "../terms";
import { useKeyText } from "../useKeyText";
import { keyDetailsSections } from "./keyDetailsText";
import { useLayoutFile } from "./useLayoutFile";

export function KeyDetails({ keyView, layer, onClose }: { keyView: KeyView; layer: number; onClose: () => void }) {
  const { bundle, state } = useWorkbench();
  const wording = useWording();
  const term = useTerms();
  const keyText = useKeyText();
  const file = useLayoutFile();
  const cols = bundle.caps.num_cols;

  const report = useMemo(
    () => buildKeyReport(state, cols, { layer, row: keyView.row, col: keyView.col, address: keyView.address, led: keyView.ledId }),
    [state, cols, layer, keyView],
  );
  const sections = useMemo(() => {
    const where = (row: number, col: number) => bundle.model.keys.find((key) => key.row === row && key.col === col)?.address ?? `row ${row}, column ${col}`;
    return keyDetailsSections(report, {
      term,
      kind: (kind) => termFor(LIBRARY_KINDS[kind].one, wording),
      describe: keyText.describe,
      describeAction: keyText.describeAction,
      layer: keyText.layer,
      where,
    });
  }, [report, term, wording, keyText, bundle.model.keys]);

  const rmk = file ? keyFromFile(report, file, state.want) : keyAsRynk(report);
  const json = useMemo(() => keyReportJson(report), [report]);

  return (
    <DetailsDialog
      title={keyView.address ?? `Row ${keyView.row}, column ${keyView.col}`}
      subtitle={report.layer.name}
      ariaLabel="Key details"
      copiedMessage="Key details copied"
      testId="key-details"
      sections={sections}
      rmk={rmk}
      rmkLoading={file === undefined}
      json={json}
      onClose={onClose}
    />
  );
}

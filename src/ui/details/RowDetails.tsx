// Details windows for a layer row, a combo row and a behavior row (ADR 0041,
// todo 25): each builds its pure report in workbench/, formats its Friendly
// sections in rowDetailsText.ts, cuts its RMK fragment from the layout file
// (falling back to Rynk notation), and renders inside the shared DetailsDialog.

import { useMemo } from "react";
import type { BehaviorKind } from "../../model/behavior-labels";
import { buildBehaviorReport, buildComboReport, buildLayerReport, rowReportJson } from "../../workbench/row-reports";
import { behaviorAsRynk, behaviorFromFile, comboAsRynk, comboFromFile, layerAsRynk, layerFromFile } from "../../workbench/row-reports-file";
import { LIBRARY_KINDS } from "../behaviors/library";
import { useLayoutFile } from "../keymap/useLayoutFile";
import { useWorkbench } from "../state";
import { termFor, useTerms, useWording } from "../terms";
import { useKeyText } from "../useKeyText";
import { DetailsDialog } from "./DetailsDialog";
import { behaviorDetailsSections, comboDetailsSections, layerDetailsSections, type RowDetailsWords } from "./rowDetailsText";

function useRowDetailsWords(): RowDetailsWords {
  const { bundle } = useWorkbench();
  const wording = useWording();
  const term = useTerms();
  const keyText = useKeyText();
  return useMemo(() => {
    const where = (row: number, col: number) =>
      bundle.model.keys.find((key) => key.row === row && key.col === col)?.address ?? `row ${row}, column ${col}`;
    return {
      term,
      kind: (kind) => termFor(LIBRARY_KINDS[kind].one, wording),
      describe: keyText.describe,
      describeAction: keyText.describeAction,
      layer: keyText.layer,
      where,
      os: keyText.os,
    };
  }, [bundle.model.keys, keyText, term, wording]);
}

export function LayerDetails({ layer, onClose }: { layer: number; onClose: () => void }) {
  const { bundle, state } = useWorkbench();
  const words = useRowDetailsWords();
  const file = useLayoutFile();
  const cols = bundle.caps.num_cols;

  const report = useMemo(() => buildLayerReport(state, cols, layer), [state, cols, layer]);
  const sections = useMemo(() => layerDetailsSections(report, words), [report, words]);
  const keys = state.want.layers[layer] ?? [];
  const rmk = file ? layerFromFile(report, file, keys, cols) : layerAsRynk(report, keys, cols);
  const json = useMemo(() => rowReportJson(report), [report]);

  return (
    <DetailsDialog
      title={report.name}
      subtitle={`Layer ${report.index}${report.isDefault ? " · default" : ""}`}
      ariaLabel="Layer details"
      copiedMessage="Layer details copied"
      testId="layer-details"
      sections={sections}
      rmk={rmk}
      rmkLoading={file === undefined}
      json={json}
      onClose={onClose}
    />
  );
}

export function ComboDetails({ slot, onClose }: { slot: number; onClose: () => void }) {
  const { bundle, state } = useWorkbench();
  const words = useRowDetailsWords();
  const file = useLayoutFile();
  const cols = bundle.caps.num_cols;

  const report = useMemo(() => buildComboReport(state, cols, slot), [state, cols, slot]);
  const sections = useMemo(() => comboDetailsSections(report, words), [report, words]);
  const rmk = file ? comboFromFile(report, file, state.want) : comboAsRynk(report);
  const json = useMemo(() => rowReportJson(report), [report]);
  const slotTag = report.slots.map((one) => `C${one}`).join(", ");

  return (
    <DetailsDialog
      title={report.name ?? slotTag}
      subtitle={report.name ? slotTag : undefined}
      ariaLabel="Combo details"
      copiedMessage="Combo details copied"
      testId="combo-details"
      sections={sections}
      rmk={rmk}
      rmkLoading={file === undefined}
      json={json}
      onClose={onClose}
    />
  );
}

export function BehaviorDetails({ kind, index, onClose }: { kind: BehaviorKind; index: number; onClose: () => void }) {
  const { bundle, state } = useWorkbench();
  const words = useRowDetailsWords();
  const file = useLayoutFile();
  const cols = bundle.caps.num_cols;

  const report = useMemo(() => buildBehaviorReport(state, cols, kind, index), [state, cols, kind, index]);
  const sections = useMemo(() => behaviorDetailsSections(report, words), [report, words]);
  const rmk = file ? behaviorFromFile(report, file, state.want) : behaviorAsRynk(report);
  const json = useMemo(() => rowReportJson(report), [report]);
  const kindLabel = words.kind(kind);

  return (
    <DetailsDialog
      title={report.name ?? `${kindLabel} ${index}`}
      subtitle={report.name ? `${kindLabel} ${index}` : undefined}
      ariaLabel="Behavior details"
      copiedMessage="Behavior details copied"
      testId="behavior-details"
      sections={sections}
      rmk={rmk}
      rmkLoading={file === undefined}
      json={json}
      onClose={onClose}
    />
  );
}

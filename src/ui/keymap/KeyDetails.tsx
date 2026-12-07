// Key details (ADR 0041), GLIDE's "Show details": everything about one key on
// one layer, read-only, to read or copy for support or a note. Three views:
// Friendly (the report in sentences, Markdown on Copy), RMK (the key and what
// it uses as the layout file writes them, or Rynk's value where the board has
// no file) and JSON (the report with the wire values). It opens in the voice
// the app speaks. Copy puts the view on the system clipboard, which is not the
// key clipboard.

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { KeyView } from "../../model/keyboard";
import { buildKeyReport, keyReportJson } from "../../workbench/key-report";
import { keyAsRynk, keyFromFile } from "../../workbench/key-report-file";
import { LIBRARY_KINDS } from "../behaviors/library";
import { CloseIcon } from "../icons";
import { Button, Segmented } from "../kit";
import { showToast } from "../messages/store";
import { useWorkbench } from "../state";
import { termFor, useTerms, useWording } from "../terms";
import { useKeyText } from "../useKeyText";
import { keyDetailsSections, sectionsMarkdown, type DetailsSection } from "./keyDetailsText";
import { useLayoutFile } from "./useLayoutFile";

type View = "friendly" | "rmk" | "json";

const VIEWS: ReadonlyArray<{ value: View; label: string }> = [
  { value: "friendly", label: "Friendly" },
  { value: "rmk", label: "RMK" },
  { value: "json", label: "JSON" },
];

function Sections({ sections }: { sections: readonly DetailsSection[] }) {
  const bold = (line: string) => line.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-ink">{part}</strong> : part));
  return (
    <div className="flex flex-col gap-3 text-body leading-relaxed text-ink" data-testid="key-details-friendly">
      {sections.map((section, i) => (
        <section key={section.title ?? i} className="flex flex-col gap-1">
          {section.title && <h3 className="text-small font-semibold uppercase tracking-widest text-faint">{section.title}</h3>}
          {section.lines.map((line) => (
            <p key={line} className={section.title ? "pl-3" : undefined}>
              {bold(line)}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

export function KeyDetails({ keyView, layer, onClose }: { keyView: KeyView; layer: number; onClose: () => void }) {
  const { bundle, state } = useWorkbench();
  const wording = useWording();
  const term = useTerms();
  const keyText = useKeyText();
  const file = useLayoutFile();
  const [view, setView] = useState<View>(wording === "friendly" ? "friendly" : "rmk");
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

  const text =
    view === "friendly" ? sectionsMarkdown(sections) : view === "json" ? keyReportJson(report) : file ? keyFromFile(report, file, state.want) : keyAsRynk(report);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = () => {
    const failed = () => showToast("Could not copy: select the text and copy it yourself.", { tone: "danger" });
    try {
      void navigator.clipboard.writeText(text).then(() => showToast("Key details copied"), failed);
    } catch {
      failed();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-well/80 p-4 backdrop-blur-md" onPointerDown={onClose}>
      <div
        role="dialog"
        aria-label="Key details"
        data-testid="key-details"
        onPointerDown={(event) => event.stopPropagation()}
        className="flex max-h-[90dvh] w-[min(96vw,560px)] flex-col gap-3 rounded-2xl border border-line-strong bg-panel p-5 shadow-2xl"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-title font-bold text-ink">{keyView.address ?? `Row ${keyView.row}, column ${keyView.col}`}</h2>
            <p className="truncate text-small text-mute">{report.layer.name}</p>
          </div>
          <Segmented size="sm" layout="fit" items={VIEWS} value={view} onChange={setView} />
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-7 cursor-pointer items-center justify-center rounded-md text-faint hover:bg-hover hover:text-ink">
            <CloseIcon size={11} />
          </button>
        </div>
        <div className="min-h-[12rem] overflow-y-auto rounded-xl border border-line bg-well p-4">
          {view === "friendly" ? (
            <Sections sections={sections} />
          ) : view === "rmk" && file === undefined ? (
            <p className="text-body text-faint">Writing the layout file…</p>
          ) : (
            <pre data-testid={`key-details-${view}`} className="whitespace-pre-wrap break-words font-mono text-small text-ink">
              {text}
            </pre>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" onClick={copy} disabled={view === "rmk" && file === undefined} reason="The layout file is still being written">
            Copy
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

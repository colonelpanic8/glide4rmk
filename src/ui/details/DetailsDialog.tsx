// Shared read-only Details window (ADR 0041, todo 25): used by Key, Layer,
// Combo and Behavior details. Three views — Friendly (formatted sections,
// Markdown on Copy), RMK (layout-file fragment or Rynk notation) and JSON —
// opening in the voice the app speaks. Copy writes to the system clipboard,
// never the Magic Clipboard.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "../icons";
import { Button, Segmented } from "../kit";
import { showToast } from "../messages/store";
import { useWording } from "../terms";
import { sectionsMarkdown, type DetailsSection } from "../keymap/keyDetailsText";

type View = "friendly" | "rmk" | "json";

const VIEWS: ReadonlyArray<{ value: View; label: string }> = [
  { value: "friendly", label: "Friendly" },
  { value: "rmk", label: "RMK" },
  { value: "json", label: "JSON" },
];

function Sections({ sections, testId }: { sections: readonly DetailsSection[]; testId: string }) {
  const bold = (line: string) =>
    line.split(/\*\*(.+?)\*\*/).map((part, i) =>
      i % 2 ? (
        <strong key={i} className="font-semibold text-ink">
          {part}
        </strong>
      ) : (
        part
      ),
    );
  return (
    <div className="flex flex-col gap-3 text-body leading-relaxed text-ink" data-testid={testId}>
      {sections.map((section, i) => (
        <section key={section.title ?? i} className="flex flex-col gap-1">
          {section.title && <h3 className="text-small font-semibold uppercase tracking-widest text-faint">{section.title}</h3>}
          {section.lines.map((line, j) => (
            <p key={`${i}-${j}`} className={section.title ? "pl-3" : undefined}>
              {bold(line)}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

export interface DetailsDialogProps {
  title: string;
  subtitle?: string;
  ariaLabel: string;
  copiedMessage: string;
  testId: string;
  sections: readonly DetailsSection[];
  rmk: string;
  rmkLoading?: boolean;
  json: string;
  onClose: () => void;
}

export function DetailsDialog({
  title,
  subtitle,
  ariaLabel,
  copiedMessage,
  testId,
  sections,
  rmk,
  rmkLoading = false,
  json,
  onClose,
}: DetailsDialogProps) {
  const wording = useWording();
  const [view, setView] = useState<View>(wording === "friendly" ? "friendly" : "rmk");

  const text = view === "friendly" ? sectionsMarkdown(sections) : view === "json" ? json : rmk;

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
      void navigator.clipboard.writeText(text).then(() => showToast(copiedMessage), failed);
    } catch {
      failed();
    }
  };

  const dialog = (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-well/80 p-4 backdrop-blur-md" onPointerDown={onClose}>
      <div
        role="dialog"
        aria-label={ariaLabel}
        data-testid={testId}
        onPointerDown={(event) => event.stopPropagation()}
        className="flex max-h-[90dvh] w-[min(96vw,560px)] flex-col gap-3 rounded-2xl border border-line-strong bg-panel p-5 shadow-2xl"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-title font-bold text-ink">{title}</h2>
            {subtitle && <p className="truncate text-small text-mute">{subtitle}</p>}
          </div>
          <Segmented size="sm" layout="fit" items={VIEWS} value={view} onChange={setView} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-7 cursor-pointer items-center justify-center rounded-md text-faint hover:bg-hover hover:text-ink"
          >
            <CloseIcon size={11} />
          </button>
        </div>
        <div className="min-h-[12rem] overflow-y-auto rounded-xl border border-line bg-well p-4">
          {view === "friendly" ? (
            <Sections sections={sections} testId={`${testId}-friendly`} />
          ) : view === "rmk" && rmkLoading ? (
            <p className="text-body text-faint">Writing the layout file…</p>
          ) : (
            <pre data-testid={`${testId}-${view}`} className="whitespace-pre-wrap break-words font-mono text-small text-ink">
              {text}
            </pre>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" onClick={copy} disabled={view === "rmk" && rmkLoading} reason="The layout file is still being written">
            Copy
          </Button>
        </div>
      </div>
    </div>
  );

  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}

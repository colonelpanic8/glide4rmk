// Check my layout window (todo 31): one list of what looks wrong across layers,
// keys, combos, behaviors, and saved-file round-trip, grouped cleanly with a
// one-click jump action to each affected item.

import { useEffect, useMemo, useState } from "react";
import { layerMetadataOf, morseProfilesOf } from "../../model/wanted";
import {
  CHECK_CATEGORIES,
  checkLayout,
  layoutCheckInputOf,
  type CheckCategory,
  type CheckSeverity,
  type CheckTarget,
  type LayoutFinding,
} from "../../workbench/layout-check";
import { canCheckSavedLayout, checkSavedLayout, type SavedLayoutCheck } from "../../workbench/layout-check-saved";
import { errorMessage } from "../../session/errors";
import { openBehaviorEditor } from "../behaviors/editor/store";
import { ChevronRightIcon, CloseIcon, ShieldIcon, SpinnerIcon, WarningIcon } from "../icons";
import { Button, Chip, SectionLabel, Segmented, cx } from "../kit";
import { useWorkbench } from "../state";
import { useTerms, useWording } from "../terms";
import { useSharedDocumentTransfer } from "../transfer-actions";
import { WordingPill } from "../WordingPill";
import { categoryTitle, formatFinding, type FormatContext } from "./format";
import { closeCheckLayout } from "./store";

type SeverityFilter = "all" | CheckSeverity;

function SeverityDot({ severity }: { severity: CheckSeverity }) {
  if (severity === "error") {
    return <WarningIcon size={14} className="mt-0.5 shrink-0 text-danger" />;
  }
  if (severity === "warning") {
    return <WarningIcon size={14} className="mt-0.5 shrink-0 text-warn" />;
  }
  return <span className="mt-1.5 size-2 shrink-0 rounded-full bg-mute" aria-hidden />;
}

function FindingRow({
  finding,
  ctx,
  onJump,
}: {
  finding: LayoutFinding;
  ctx: FormatContext;
  onJump: (target: CheckTarget) => void;
}) {
  const formatted = formatFinding(finding, ctx);
  return (
    <li
      data-finding={finding.id}
      data-severity={finding.severity}
      className={cx(
        "flex items-start gap-3 rounded-xl border px-3.5 py-2.5",
        finding.severity === "error"
          ? "border-danger/40 bg-danger-dim/20"
          : "border-line bg-well/50",
      )}
    >
      <SeverityDot severity={finding.severity} />
      <div className="min-w-0 flex-1">
        <div className="text-ui font-semibold text-ink">{formatted.title}</div>
        <p className="mt-0.5 text-body text-mute">{formatted.explanation}</p>
        {formatted.details && formatted.details.length > 0 && (
          <ul className="mt-1.5 flex flex-col gap-0.5 border-l-2 border-line-strong pl-2.5 text-small text-mute">
            {formatted.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        )}
      </div>
      {finding.target && formatted.jumpLabel && (
        <Button
          variant="outline"
          className="shrink-0 py-1 text-body"
          onClick={() => onJump(finding.target!)}
        >
          {formatted.jumpLabel}
          <ChevronRightIcon size={12} />
        </Button>
      )}
    </li>
  );
}

export function CheckLayoutWindow() {
  const { bundle, state, dispatch } = useWorkbench();
  const { workspaceName } = useSharedDocumentTransfer();
  const term = useTerms();
  const wording = useWording();
  const [filter, setFilter] = useState<SeverityFilter>("all");
  const [fileCheck, setFileCheck] = useState<{
    busy: boolean;
    result: SavedLayoutCheck | null;
    error: string | null;
  }>({ busy: false, result: null, error: null });

  // Reset a previous file-check result when the layout changes.
  useEffect(() => {
    setFileCheck((prev) => (prev.result || prev.error ? { busy: false, result: null, error: null } : prev));
  }, [state.want]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeCheckLayout();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const report = useMemo(
    () =>
      checkLayout(
        layoutCheckInputOf(state, bundle, {
          savedCheck: fileCheck.result?.check ?? null,
          savedFormat: fileCheck.result?.formatLabel,
        }),
      ),
    [state, bundle, fileCheck.result],
  );

  const formatCtx = useMemo<FormatContext>(
    () => ({
      wording,
      cols: bundle.caps.num_cols,
      metadata: layerMetadataOf(state),
      keys: bundle.model.keys,
      labels: state.labels,
      profiles: morseProfilesOf(state),
    }),
    [wording, bundle, state],
  );

  const visible = useMemo(
    () => (filter === "all" ? report.findings : report.findings.filter((f) => f.severity === filter)),
    [report.findings, filter],
  );

  const groups = useMemo(() => {
    const out: Array<{ category: CheckCategory; items: LayoutFinding[] }> = [];
    for (const category of CHECK_CATEGORIES) {
      const items = visible.filter((finding) => finding.category === category);
      if (items.length > 0) out.push({ category, items });
    }
    return out;
  }, [visible]);

  const jumpTo = (target: CheckTarget) => {
    if (target.kind === "layer") {
      dispatch({ type: "mode", mode: "keymap" });
      dispatch({ type: "uiLayer", layer: target.layer });
      dispatch({ type: "select", selection: null });
    } else if (target.kind === "key") {
      dispatch({ type: "mode", mode: "keymap" });
      dispatch({ type: "uiLayer", layer: target.layer });
      dispatch({ type: "select", selection: { type: "key", row: target.row, col: target.col } });
    } else if (target.kind === "encoder") {
      dispatch({ type: "mode", mode: "keymap" });
      dispatch({ type: "uiLayer", layer: target.layer });
      dispatch({ type: "select", selection: { type: "encoder", id: target.id } });
    } else if (target.kind === "combo") {
      dispatch({ type: "mode", mode: "keymap" });
      dispatch({ type: "select", selection: { type: "combo", index: target.index } });
    } else {
      openBehaviorEditor(target.behavior, target.slot);
    }
    closeCheckLayout();
  };

  const runFileCheck = async () => {
    setFileCheck({ busy: true, result: null, error: null });
    try {
      const result = await checkSavedLayout(bundle, state, {
        name: workspaceName,
        previous: bundle.workspace?.sourceText,
      });
      setFileCheck({ busy: false, result, error: null });
    } catch (error) {
      setFileCheck({ busy: false, result: null, error: errorMessage(error) });
    }
  };

  const canCheckFile = canCheckSavedLayout(bundle);
  const { counts } = report;

  const filterItems = [
    { value: "all" as const, label: term("check.filterAll", { count: counts.total }) },
    ...(counts.error > 0
      ? [{ value: "error" as const, label: term("check.filterErrors", { count: counts.error }) }]
      : []),
    ...(counts.warning > 0
      ? [{ value: "warning" as const, label: term("check.filterWarnings", { count: counts.warning }) }]
      : []),
    ...(counts.info > 0
      ? [{ value: "info" as const, label: term("check.filterInfo", { count: counts.info }) }]
      : []),
  ];
  const activeFilter = filterItems.some((item) => item.value === filter) ? filter : "all";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-well/80 backdrop-blur-md sm:p-4"
      onClick={closeCheckLayout}
    >
      <div
        role="dialog"
        aria-label={term("check.title")}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden border-line-strong bg-panel shadow-2xl max-sm:h-dvh max-sm:max-h-none sm:rounded-2xl sm:border"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-title font-bold text-ink">
              <ShieldIcon size={18} className="shrink-0 text-accent" />
              {term("check.title")}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {counts.total === 0 ? (
                <span className="text-body text-ok">{term("check.allGood")}</span>
              ) : (
                <>
                  {counts.error > 0 && (
                    <Chip tone="danger">{term("check.filterErrors", { count: counts.error })}</Chip>
                  )}
                  {counts.warning > 0 && (
                    <Chip tone="accent">{term("check.filterWarnings", { count: counts.warning })}</Chip>
                  )}
                  {counts.info > 0 && (
                    <Chip tone="neutral">{term("check.filterInfo", { count: counts.info })}</Chip>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <WordingPill />
            <button
              type="button"
              aria-label="Close"
              onClick={closeCheckLayout}
              className="flex size-7 cursor-pointer items-center justify-center rounded-md text-mute hover:bg-hover hover:text-ink"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </div>

        {filterItems.length > 2 && (
          <div className="shrink-0 border-b border-line-soft px-5 py-2.5">
            <Segmented
              items={filterItems}
              value={activeFilter}
              onChange={setFilter}
              size="sm"
              layout="fit"
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {counts.total === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-line-soft bg-well/50 px-6 py-10 text-center">
              <ShieldIcon size={28} className="text-ok" />
              <div className="mt-3 text-ui font-semibold text-ink">{term("check.allGood")}</div>
              <p className="mt-1 text-body text-mute">{term("check.allGoodDetail")}</p>
            </div>
          ) : groups.length === 0 ? (
            <p className="py-8 text-center text-body text-mute">{term("check.noMatchFilter")}</p>
          ) : (
            <div className="flex flex-col gap-5">
              {groups.map(({ category, items }) => (
                <section key={category} aria-label={categoryTitle(category, wording)}>
                  <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                    <SectionLabel>{categoryTitle(category, wording)}</SectionLabel>
                    <span className="tnum text-small text-faint">{items.length}</span>
                  </div>
                  <ul className="flex flex-col gap-2">
                    {items.map((finding) => (
                      <FindingRow key={finding.id} finding={finding} ctx={formatCtx} onJump={jumpTo} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
          <div className="flex min-w-0 items-center gap-2 text-body">
            {canCheckFile && (
              <Button
                variant="outline"
                className="py-1 text-body"
                disabled={fileCheck.busy}
                reason={term("check.fileCheckBusy")}
                onClick={() => void runFileCheck()}
              >
                {fileCheck.busy && <SpinnerIcon size={13} />}
                {fileCheck.busy ? term("check.fileCheckBusy") : term("check.runFileCheck")}
              </Button>
            )}
            {fileCheck.result?.check.ok && (
              <span className="text-small text-ok">
                {term("check.fileCheckPassed", { format: fileCheck.result.formatLabel })}
              </span>
            )}
            {fileCheck.error && (
              <span className="text-small text-danger">
                {term("check.fileCheckFailed", { reason: fileCheck.error })}
              </span>
            )}
          </div>
          <Button variant="ghost" onClick={closeCheckLayout}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

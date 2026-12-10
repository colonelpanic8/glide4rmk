// Read-only code dock beside the keymap canvas: shows the open layer's
// `[[layer]]` entry cut from the layout file a save would write now, or Rynk's
// notation row by row when the board has no layout file. Never writes to the
// layout; Copy writes to the system clipboard only.

import { useMemo, type CSSProperties } from "react";
import { layerMetadataOf } from "../../model/wanted";
import { layerAsRynk, layerFromFile } from "../../workbench/key-report-file";
import { CloseIcon } from "../icons";
import { Button } from "../kit";
import { layerName } from "../layer-names";
import { showToast } from "../messages/store";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { closeCodeDock } from "./codeDockStore";
import { useLayoutFile } from "./useLayoutFile";

export function CodeDock({ width }: { width: number }) {
  const { bundle, state } = useWorkbench();
  const term = useTerms();
  const file = useLayoutFile();
  const cols = bundle.caps.num_cols;
  const activeLayer = state.uiLayer;
  const openLayerName = layerName(layerMetadataOf(state), activeLayer);
  const loading = file === undefined;

  const fileLayer = useMemo(() => (file ? layerFromFile(file, activeLayer) : null), [file, activeLayer]);
  const text = useMemo(
    () => (loading ? null : (fileLayer ?? layerAsRynk(state.want, cols, activeLayer))),
    [loading, fileLayer, state.want, cols, activeLayer],
  );
  const fallbackNotice =
    file === null
      ? term("codeDock.noFile")
      : file !== undefined && fileLayer === null
        ? term("codeDock.layerNotInFile")
        : null;

  const copy = () => {
    if (text === null) return;
    const failed = () => showToast(term("codeDock.copyFailed"), { tone: "danger" });
    try {
      void navigator.clipboard.writeText(text).then(() => showToast(term("codeDock.copied")), failed);
    } catch {
      failed();
    }
  };

  return (
    <aside
      aria-label={term("codeDock.title")}
      data-testid="code-dock"
      style={{ "--code-dock-width": `${width}px` } as CSSProperties}
      className="flex min-h-0 shrink-0 flex-col border-l border-line bg-panel max-lg:max-h-[320px] max-lg:w-full max-lg:border-t max-lg:border-l-0 lg:w-(--code-dock-width)"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-body font-semibold text-ink">{term("codeDock.title")}</h2>
            <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-caption font-medium text-faint">
              {term("codeDock.readOnly")}
            </span>
          </div>
          <p className="truncate text-small text-mute" data-testid="code-dock-layer">
            {openLayerName}
          </p>
        </div>
        <Button
          variant="ghost"
          className="px-2 py-1 text-small"
          onClick={copy}
          disabled={loading || text === null}
          reason={term("codeDock.writing")}
          aria-label={term("codeDock.copy")}
          title={term("codeDock.copy")}
        >
          Copy
        </Button>
        <button
          type="button"
          onClick={closeCodeDock}
          aria-label={term("codeDock.close")}
          title={term("codeDock.close")}
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-faint hover:bg-hover hover:text-ink"
        >
          <CloseIcon size={11} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-well p-3.5">
        {loading ? (
          <p className="text-body text-faint" role="status" data-testid="code-dock-loading">
            {term("codeDock.writing")}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {fallbackNotice && (
              <p className="text-small text-mute" data-testid="code-dock-fallback">
                {fallbackNotice}
              </p>
            )}
            <pre
              data-testid="code-dock-text"
              className="select-text whitespace-pre font-mono text-small leading-relaxed text-ink"
            >
              {text}
            </pre>
          </div>
        )}
      </div>
    </aside>
  );
}

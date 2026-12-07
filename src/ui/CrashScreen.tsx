// The crash screen, as GLIDE's (dev/ui/crashScreen.jsx): an error while
// rendering shows this instead of a blank page. It gives the error to copy and
// the layout as it was just before (crash-kept.ts), downloaded as Save saves it
// (workbench/save-file.ts, behind Guard's read-back), to open again after Reload.

import { Component, useState, type ErrorInfo, type ReactNode } from "react";
import { FORMAT_LABEL } from "../config/document";
import { errorMessage } from "../session/errors";
import { renderSave, saveFormats } from "../workbench/save-file";
import { keptForCrash, type KeptLayout } from "./crash-kept";
import { Button } from "./kit";
import { downloadSaved } from "./save-download";
import { useTerms } from "./terms";

/** What to copy: the error and where it happened, and the browser. */
function crashDetails(error: unknown, componentStack: string, userAgent: string): string {
  const what = error instanceof Error ? error.stack || `${error.name}: ${error.message}` : String(error);
  return `${what}${componentStack ? `\n\nWhere:${componentStack}` : ""}\n\n${userAgent}`;
}

function CrashScreen({ error, componentStack, kept }: { error: unknown; componentStack: string; kept: KeptLayout | null }) {
  const term = useTerms();
  const [copied, setCopied] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const details = crashDetails(error, componentStack, navigator.userAgent);
  const format = kept ? saveFormats(kept.bundle)[0] : undefined;
  const copy = () => {
    // Without a clipboard the text can still be selected in the box.
    navigator.clipboard?.writeText(details).then(() => setCopied(true), () => {});
  };
  const download = async () => {
    if (!kept || !format) return;
    try {
      const file = await renderSave(kept.bundle, kept.state, format, kept.source);
      if (await downloadSaved(file, format)) setOutcome(term("crash.downloaded", { name: file.filename }));
    } catch (failure) {
      setOutcome(term("crash.notDownloaded", { reason: errorMessage(failure) }));
    }
  };
  return (
    <div role="alert" data-testid="crash-screen" className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-bg p-4">
      <div className="flex w-full max-w-lg flex-col gap-4 rounded-2xl border border-line-strong bg-panel p-6 text-ink shadow-2xl">
        <div className="text-title font-semibold">{term("crash.title")}</div>
        <p className="text-ui text-mute">{term(format ? "crash.kept" : "crash.nothingKept")}</p>
        <textarea
          readOnly
          value={details}
          rows={6}
          aria-label={term("crash.copy")}
          className="w-full resize-none rounded-lg border border-line bg-raised p-3 font-mono text-small text-mute outline-none"
        />
        <p className="text-small text-mute">{term("crash.send")}</p>
        {outcome && <p className="text-small text-ink">{outcome}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button onClick={copy}>{copied ? "Copied" : term("crash.copy")}</Button>
          {format && <Button onClick={() => void download()}>{term("crash.download", { format: FORMAT_LABEL[format] })}</Button>}
          <Button variant="primary" onClick={() => window.location.reload()}>{term("crash.reload")}</Button>
        </div>
      </div>
    </div>
  );
}

interface CrashState {
  error: unknown;
  componentStack: string;
  kept: KeptLayout | null;
}

/** Wraps the app: a render error anywhere below it shows the crash screen. */
export class CrashGuard extends Component<{ children: ReactNode }, CrashState> {
  state: CrashState = { error: null, componentStack: "", kept: null };

  static getDerivedStateFromError(error: unknown): Partial<CrashState> {
    // Taken now: the workbench's clean-up, which runs next, ends the kept layout.
    return { error: error ?? new Error("Unknown error"), kept: keptForCrash.get() };
  }

  componentDidCatch(_error: unknown, info: ErrorInfo): void {
    this.setState({ componentStack: info.componentStack ?? "" });
  }

  render() {
    const { error, componentStack, kept } = this.state;
    return error ? <CrashScreen error={error} componentStack={componentStack} kept={kept} /> : this.props.children;
  }
}

// Modal dialog to open or import a public layout file from a GitHub, Gist,
// or direct .toml / .json link. Validates and downloads the text before
// closing so URL or network problems stay beside the input to fix and retry,
// while parsing, Guard, and commits stay on the one document import path.

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { fetchLayoutFromUrl, parseLayoutUrl, type FetchedLayout } from "../config/url-import";
import { errorMessage } from "../session/errors";
import { LinkIcon, SpinnerIcon, WarningIcon } from "./icons";
import { Button, TextInput, cx } from "./kit";
import { useTerms } from "./terms";

export interface UrlImportDialogProps {
  /** Opens a layout offline ("open") or imports it into a keyboard ("import"). */
  mode: "open" | "import";
  onLoaded: (layout: FetchedLayout) => void;
  onClose: () => void;
}

export function UrlImportDialog({ mode, onLoaded, onClose }: UrlImportDialogProps) {
  const term = useTerms();
  const titleId = useId();
  const descId = useId();
  const inputId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal?.();
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const checked = parseLayoutUrl(url);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setBusy(true);
    try {
      const fetched = await fetchLayoutFromUrl(url, { signal: controller.signal });
      if (controller.signal.aborted) return;
      abortRef.current = null;
      setBusy(false);
      onClose();
      onLoaded(fetched);
    } catch (err) {
      if (controller.signal.aborted) return;
      abortRef.current = null;
      setBusy(false);
      setError(errorMessage(err));
    }
  };

  const title = term(mode === "open" ? "urlImport.titleOpen" : "urlImport.titleImport");
  const submitLabel = term(mode === "open" ? "urlImport.submitOpen" : "urlImport.submitImport");
  const empty = url.trim().length === 0;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) cancel();
      }}
      className={cx(
        "m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border border-line bg-panel p-0 text-ink shadow-xl",
        "backdrop:bg-well/70 backdrop:backdrop-blur-[1px]",
      )}
    >
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4 p-5" noValidate>
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-raised text-accent">
            <LinkIcon size={16} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id={titleId} className="text-title font-semibold text-ink">
              {title}
            </h2>
            <p id={descId} className="text-body leading-relaxed text-mute">
              {term("urlImport.description")}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-small font-medium text-mute">
            {term("urlImport.label")}
          </label>
          <TextInput
            id={inputId}
            type="url"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            value={url}
            placeholder={term("urlImport.placeholder")}
            onChange={(event) => {
              setUrl(event.target.value);
              if (error) setError(null);
            }}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/40 bg-well px-3 py-2.5 text-body leading-relaxed text-danger"
          >
            <WarningIcon size={15} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1 whitespace-pre-line break-words">{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || empty}
            reason={busy ? term("urlImport.downloading") : term("urlImport.emptyReason")}
          >
            {busy && <SpinnerIcon size={14} />}
            {busy ? term("urlImport.downloading") : submitLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

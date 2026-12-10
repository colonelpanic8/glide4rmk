// Session request trace, with a way to get it off the machine, and the
// lighting report: one line for the firmware team (workbench/lighting-report.ts).

import { useEffect, useState } from "react";
import { isRequest, sessionLog } from "../../session/diagnostics";
import { lightingReport } from "../../workbench/lighting-report";
import { Button, Chip, Panel, SectionLabel, cx } from "../kit";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";

/** Copies `text`, and says so for two seconds; clipboard access can be denied, and the text is on show anyway. */
function useCopy(): [copied: boolean, copy: (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return [copied, copy];
}

/** The lighting report, to paste to the firmware team. */
function LightingReport() {
  const { bundle, state } = useWorkbench();
  const term = useTerms();
  const [copied, copy] = useCopy();
  const line = lightingReport(bundle, state);
  return (
    <div className="mt-4 border-t border-line-soft pt-3">
      <div className="text-body font-semibold text-ink">{term("device.lightingReport")}</div>
      <p className="mt-1 text-small leading-relaxed text-faint">
        {term("device.lightingReportHint")}
      </p>
      <div className="mt-2 rounded-md border border-line-soft bg-well p-2 font-mono text-small leading-relaxed break-words text-mute" data-lighting-report>
        {line}
      </div>
      <Button variant="outline" className="mt-2" onClick={() => void copy(line)}>
        {copied ? "Copied" : term("device.copyLightingReport")}
      </Button>
    </div>
  );
}

/** The recent request trace, with a way to get it off the machine. Console
 *  logs are not reachable in the desktop app, so the copy button is the point
 *  of this panel — a stalled or failing op is visible here after the fact. */
export function DiagnosticsCard() {
  const term = useTerms();
  const [, setTick] = useState(0);
  const [copied, copyText] = useCopy();

  // The log is mutated outside React; poll while the panel is open.
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const records = sessionLog.entries();
  const recent = records.slice(-12);
  const failures = records.filter((r) => isRequest(r) && r.outcome !== "ok").length;

  const copy = () => copyText(sessionLog.format());

  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between gap-3">
        <SectionLabel>{term("device.diagnostics")}</SectionLabel>
        <Chip tone={failures > 0 ? "danger" : "neutral"}>
          {records.length} recorded{failures > 0 ? ` · ${failures} failed` : ""}
        </Chip>
      </div>
      <p className="mt-2 text-body leading-relaxed text-mute">
        Every request to the keyboard, with how long it took. Copy this if something misbehaves.
        Set <code className="text-faint">localStorage["rynk:debug"] = "1"</code> to mirror it to the
        console.
      </p>
      {recent.length === 0 && (
        <p className="mt-2 text-small text-faint">
          Nothing recorded yet. Simulated boards answer in-process and are not traced — this fills
          in against a real keyboard.
        </p>
      )}
      {recent.length > 0 && (
        <div className="mt-3 max-h-48 overflow-y-auto rounded-md border border-line-soft bg-well p-2 font-mono text-small leading-relaxed">
          {recent.map((record, index) => (
            <div
              key={index}
              className={cx(
                "truncate",
                !isRequest(record)
                  ? "text-accent"
                  : record.outcome === "ok"
                    ? "text-faint"
                    : "text-danger",
              )}
              title={isRequest(record) ? (record.detail ?? record.op) : record.message}
            >
              {isRequest(record)
                ? `${record.op} ${record.outcome} ${record.durationMs.toFixed(0)}ms`
                : record.message}
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        <Button variant="outline" onClick={copy}>
          {copied ? "Copied" : term("device.copyTrace")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            sessionLog.clear();
            setTick((n) => n + 1);
          }}
        >
          Clear
        </Button>
      </div>
      <LightingReport />
    </Panel>
  );
}


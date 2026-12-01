// The persisted policy that lets the USB cable pick the output transport.

import { useEffect, useState } from "react";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";

/** Shown only where the keyboard has Bluetooth (DeviceMode asks the capability). */
export function AutoSwitchToggle() {
  const { bundle, io } = useWorkbench();
  const term = useTerms();
  const session = bundle.session;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    session.device.autoSwitchTransport().then(
      (next) => {
        if (!cancelled) setEnabled(next);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [session]);

  // Firmware without the policy never answers, so the row stays hidden.
  if (enabled === null) return null;

  const toggle = async (next: boolean) => {
    setBusy(true);
    setError(null);
    const result = await io.setFollowCable(next);
    if (result.ok) setEnabled(next);
    else setError(result.message);
    setBusy(false);
  };

  return (
    <div className="py-1">
      <label className="flex cursor-pointer items-baseline justify-between gap-4 text-body text-mute">
        <span>{term("device.followCable")}</span>
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={(event) => void toggle(event.target.checked)}
          className="accent-(--color-accent)"
        />
      </label>
      <p className="mt-1 text-small leading-relaxed text-faint">
        {term("device.followCableHint")}
      </p>
      {error && <div className="mt-1 text-small text-danger">Not changed: {error}</div>}
    </div>
  );
}

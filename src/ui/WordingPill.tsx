// The Friendly | RMK pill a screen shows in its header, as GLIDE's Friendly |
// ZMK pill: it changes the voice for every screen while this keyboard or file
// is open, and saves nothing; Settings → Terminology keeps the default (ADR 0040).

import { Segmented } from "./kit";
import { WORDING_CHOICES, setSessionWording, useWording } from "./terms";

export function WordingPill({ className }: { className?: string }) {
  const wording = useWording();
  return (
    <div role="group" aria-label="Terminology" className={className}>
      <Segmented size="sm" layout="fit" items={WORDING_CHOICES} value={wording} onChange={setSessionWording} />
    </div>
  );
}

// Layout properties' RGB Lighting tab (ADR 0016, 0068): the background under
// every key's light. The rules and the firmware's own lights are the Status
// lights tab, how layers light the Layer lights tab; the background moves to
// RGB Effects with item 62, and this tab goes.

import { BackgroundPanel } from "../lighting/BackgroundPanel";

export function LightingSection() {
  return (
    <div className="flex flex-col gap-4">
      <BackgroundPanel />
    </div>
  );
}

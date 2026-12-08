// Layout properties' RGB Lighting tab (ADR 0016, 0068) on simulated boards:
// the background, and Advanced only where the keyboard has rules or firmware
// lights.

import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { ConnectedBundle, WorkbenchState } from "../../model/workbench-state";
import { mockProvider, type BoardSpec } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { ortho60Board } from "../../session/mock/ortho60";
import { stub48Board } from "../../session/mock/stub48";
import { renderInWorkbench } from "../../test/workbench";
import { openBundle } from "../../workbench/open";
import { LightingSection } from "./LightingSection";

async function onBoard(spec: BoardSpec, run: (bundle: ConnectedBundle) => void): Promise<void> {
  const session = await mockProvider(spec).connect();
  try {
    run(await openBundle(session));
  } finally {
    await session.close();
  }
}

function draw(node: ReactElement, bundle: ConnectedBundle, state: Partial<WorkbenchState> = {}): string {
  return renderInWorkbench(node, { bundle, state });
}

describe("RGB Lighting", () => {
  it("shows the background with Advanced closed, and leaves the Lights switch to the RGB Overview", async () => {
    await onBoard(glove80Board, (bundle) => {
      const html = draw(<LightingSection />, bundle);
      expect(html).toContain("Background");
      expect(html).not.toContain('role="switch"');
      expect(html).toMatch(/aria-expanded="false"[^>]*>.*Advanced/);
      expect(html).not.toContain("data-scene-budget");
    });
  });

  it("shows the background's colour, mode and speed while it is on", async () => {
    await onBoard(ortho60Board, (bundle) => {
      const html = draw(<LightingSection />, bundle);
      expect(html).toMatch(/type="checkbox"[^>]*checked=""/);
      for (const slider of ["Hue", "Saturation", "Value", "Speed"]) expect(html).toContain(`>${slider}</span>`);
      expect(html).toContain("Breathe");
    });
  });

  it("leaves Advanced out on a keyboard with no rules or firmware lights", async () => {
    await onBoard(stub48Board, (bundle) => {
      const html = draw(<LightingSection />, bundle);
      expect(html).toContain("Background");
      expect(html).not.toContain("Advanced");
    });
  });
});

// Live mode (Layout properties → Insights): previews live maintenance-mode and
// automatic split-link rules on the canvas and shows their state in the panel.

import { describe, expect, it } from "vitest";
import { mockProvider } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import type { RuntimeLightingRule } from "../../session/types";
import { renderInWorkbench, renderOnBoard } from "../../test/workbench";
import { initialWorkbenchState } from "../../workbench/initial-state";
import { openBundle } from "../../workbench/open";
import { effectColor } from "../lighting/decor";
import { LiveMode } from "./LiveMode";

const solid = (r: number, g: number, b: number) => ({ Solid: { color: { r, g, b } } });

function rule(ledId: number, effect: ReturnType<typeof solid>, extra: Partial<RuntimeLightingRule>): RuntimeLightingRule {
  return {
    cell: {
      conditions: { layer: undefined, battery: undefined, output_mode: undefined },
      led_id: ledId,
      effect,
    },
    connection: undefined,
    effects: undefined,
    layers: undefined,
    indicators: undefined,
    ...extra,
  };
}

describe("LiveMode maintenance and split-link preview", () => {
  // Distinctive colours not present in Glove80's stock compiled scenes.
  const maintColor = solid(241, 17, 133);
  const splitColor = solid(19, 211, 173);
  const rules = [
    rule(0, maintColor, { maintenance: { unlocked: false } }),
    rule(1, splitColor, { split_transport: { link: "Wired", force: "Auto" } }),
  ];

  it("lights matching maintenance and split-link rules and reports both in the device panel", async () => {
    const html = await renderOnBoard(
      {
        ...glove80Board,
        compiledScenes: [],
        seedScenes: [],
        conditionalScenes: [],
        seedRuntimeConditionalScenes: rules,
        lightingOutputMode: { ...glove80Board.lightingOutputMode!, effective_enabled: true },
        maintenanceMode: { enabled: false, default_enabled: true },
        splitTransport: { auto: true, forced: "Auto", cable_detected: true, wired_active: true },
      },
      <LiveMode />,
    );
    expect(html).toContain(effectColor(maintColor));
    expect(html).toContain(effectColor(splitColor));
    expect(html).toContain("locked · default unlocked");
    expect(html).toContain("wired · auto");
  });

  it("leaves maintenance and split-link rules dark when their live state is unknown", async () => {
    const session = await mockProvider({
      ...glove80Board,
      compiledScenes: [],
      seedScenes: [],
      conditionalScenes: [],
      seedRuntimeConditionalScenes: rules,
      lightingOutputMode: { ...glove80Board.lightingOutputMode!, effective_enabled: true },
    }).connect();
    try {
      const bundle = await openBundle(session);
      const state = initialWorkbenchState(bundle);
      const html = renderInWorkbench(<LiveMode />, {
        bundle,
        state: {
          ...state,
          device: { ...state.device, maintenanceMode: null, splitTransport: null },
        },
      });
      expect(html).not.toContain(effectColor(maintColor));
      expect(html).not.toContain(effectColor(splitColor));
      expect(html).not.toContain(">Maintenance<");
      expect(html).not.toContain(">Split link<");
    } finally {
      await session.close();
    }
  });
});

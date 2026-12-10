import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import "../../test/wasm";
import { parseDocument } from "../../config/document";
import { offlineGlove80Catalog, openOfflineGlove80 } from "../../session/offline/glove80";
import { speak, VOICES } from "../../test/voices";
import { renderInWorkbench } from "../../test/workbench";
import { initialWorkbenchState } from "../../workbench/initial-state";
import { openBundle } from "../../workbench/open";
import { setWording, termFor } from "../terms";
import { BehaviorDetails, ComboDetails, LayerDetails } from "./RowDetails";

async function withTailorKeyBundle<T>(run: (bundle: Awaited<ReturnType<typeof openBundle>>) => T): Promise<T> {
  const text = readFileSync("src/test/fixtures/glove80-tailorkey-qwerty.toml", "utf8");
  const session = openOfflineGlove80(parseDocument(text, offlineGlove80Catalog()).snapshot);
  try {
    return run(await openBundle(session));
  } finally {
    await session.close();
  }
}

afterEach(() => {
  setWording("technical");
});

describe.each(VOICES)("RowDetails render tests in the %s voice", (voice) => {
  it("renders LayerDetails for a layer row", async () => {
    speak(voice);
    await withTailorKeyBundle((bundle) => {
      const html = renderInWorkbench(<LayerDetails layer={4} onClose={() => {}} />, {
        bundle,
        state: initialWorkbenchState(bundle),
      });
      expect(html).toContain('data-testid="layer-details"');
      expect(html).toContain("Cursor");
      expect(html).toContain("Layer 4");
      if (voice === "friendly") {
        expect(html).toContain('data-testid="layer-details-friendly"');
        expect(html).toContain(termFor("details.reachedFrom", voice));
        expect(html).toContain("Base");
      } else {
        expect(html).toContain("Writing the layout file…");
      }
    });
  });

  it("renders ComboDetails for a combo row", async () => {
    speak(voice);
    await withTailorKeyBundle((bundle) => {
      const html = renderInWorkbench(<ComboDetails slot={0} onClose={() => {}} />, {
        bundle,
        state: initialWorkbenchState(bundle),
      });
      expect(html).toContain('data-testid="combo-details"');
      expect(html).toContain("C0, C1");
      if (voice === "friendly") {
        expect(html).toContain('data-testid="combo-details-friendly"');
        expect(html).toContain(termFor("details.comboTriggers", voice));
        expect(html).toContain(termFor("details.comboLayers", voice));
        expect(html).toContain("50 ms");
      } else {
        expect(html).toContain("Writing the layout file…");
      }
    });
  });

  it("renders BehaviorDetails for macro, morse, fork and profile rows", async () => {
    speak(voice);
    await withTailorKeyBundle((bundle) => {
      const state = initialWorkbenchState(bundle);
      const cases = [
        { kind: "macros" as const, index: 0, expectFriendly: termFor("details.macroOps", voice) },
        { kind: "morse" as const, index: 2, expectFriendly: termFor("details.morseActions", voice) },
        { kind: "forks" as const, index: 0, expectFriendly: termFor("fork.trigger", voice) },
        { kind: "profiles" as const, index: 3, expectFriendly: "HRM_pinky_v1_TK" },
      ];
      for (const one of cases) {
        const html = renderInWorkbench(<BehaviorDetails kind={one.kind} index={one.index} onClose={() => {}} />, {
          bundle,
          state,
        });
        expect(html, one.kind).toContain('data-testid="behavior-details"');
        if (voice === "friendly") {
          expect(html, one.kind).toContain('data-testid="behavior-details-friendly"');
          expect(html, one.kind).toContain(one.expectFriendly);
        } else {
          expect(html, one.kind).toContain("Writing the layout file…");
        }
      }
    });
  });
});

describe("RowDetails without a layout file", () => {
  it("falls back to Rynk notation on the RMK tab for plain boards", () => {
    speak("technical");
    const html = renderInWorkbench(<LayerDetails layer={0} onClose={() => {}} />, {
      bundle: { caps: { num_layers: 2, num_cols: 2 } },
      state: {
        want: {
          layers: [[{ Single: { Key: { Hid: "A" } } }, "No"], ["Transparent", "No"]],
          defaultLayer: 0,
        },
      },
    });
    expect(html).toContain('data-testid="layer-details-rmk"');
    expect(html).toContain("Single(Key(Hid(A)))");
  });
});

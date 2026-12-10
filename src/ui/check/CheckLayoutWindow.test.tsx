import { describe, expect, it } from "vitest";
import type { ComboDefinition, Morse } from "../../model/action-types";
import { encodeMacros, hidStep } from "../../model/macros";
import { emptyMorseProfile, noStateBits } from "../../model/slots";
import { key, layout, mo, row } from "../../test/image";
import { testState } from "../../test/state";
import { speak, VOICES } from "../../test/voices";
import { renderInWorkbench } from "../../test/workbench";
import { termFor } from "../terms";
import { CheckLayoutWindow } from "./CheckLayoutWindow";

const sampleMorse: Morse = {
  profile: emptyMorseProfile(),
  actions: [[2, { Key: { Hid: "A" } }]],
};

describe("CheckLayoutWindow (render)", () => {
  describe.each(VOICES)("in the %s voice", (voice) => {
    it("shows an all-clear message when the layout has no problems", () => {
      speak(voice);
      const want = layout().layer("Base", row("A B MO(1) --")).layer("Nav", row("__ C D E")).build();
      const state = testState({ bundle: { caps: { num_cols: 4, num_rows: 1, num_layers: 2 } }, state: { want } });
      const html = renderInWorkbench(
        <CheckLayoutWindow />,
        { bundle: { caps: { num_cols: 4, num_rows: 1, num_layers: 2 } }, state },
        { workspaceName: "my-layout", migrationTarget: null },
      );
      expect(html).toContain(termFor("check.title", voice));
      expect(html).toContain(termFor("check.allGood", voice));
      expect(html).toContain('aria-label="Terminology"');
    });

    it("lists grouped findings across broken refs, unreachable layers, keys, combos, and behaviors", () => {
      speak(voice);
      const incompleteCombo: ComboDefinition = {
        Positions: { positions: [{ row: 0, col: 0 }], output: key("X"), layers: 0xffffffff },
      };
      const want = layout()
        .layer("Base", [mo(9), "Transparent", key("A"), key("B")])
        .layer("Hidden", row("C D E F"))
        .combo(incompleteCombo)
        .morse(sampleMorse)
        .fork({
          trigger: key("Z"),
          negative_output: key("Z"),
          positive_output: key("Y"),
          match_any: noStateBits(),
          match_none: noStateBits(),
          kept_modifiers: noStateBits().modifiers,
          bindable: true,
          layers: 0xffffffff,
        })
        .with({
          macroOps: encodeMacros([{ steps: [hidStep("tap", "Enter")] }]),
          morseProfiles: [{ index: 0, name: "Fast", profile: emptyMorseProfile() }],
        })
        .build();

      const bundle = {
        caps: { num_cols: 4, num_rows: 1, num_layers: 2 },
        model: {
          keys: [
            { row: 0, col: 0, address: "LH-C1R1" },
            { row: 0, col: 1, address: "LH-C2R1" },
            { row: 0, col: 2, address: "LH-C3R1" },
            { row: 0, col: 3, address: "LH-C4R1" },
          ],
        },
      };
      const state = testState({ bundle, state: { want } });
      const html = renderInWorkbench(
        <CheckLayoutWindow />,
        { bundle, state },
        { workspaceName: "my-layout", migrationTarget: null },
      );

      const plain = html.replace(/&amp;/g, "&").replace(/&#x27;/g, "'");
      expect(plain).toContain(termFor("check.cat.broken", voice));
      expect(plain).toContain(termFor("check.cat.layers", voice));
      expect(plain).toContain(termFor("check.cat.keys", voice));
      expect(plain).toContain(termFor("check.cat.combos", voice));
      expect(plain).toContain(termFor("check.cat.behaviors", voice));
      // Key place uses physical address words rather than raw matrix coordinates.
      expect(plain).toContain("Left hand · row 1, column 2");
      expect(plain).toContain("Hidden");
      // Behavior names follow the active voice (Morse vs Tap pattern, Fork vs Conditional key).
      expect(plain).toContain(`${termFor("kind.morse", voice)} 0`);
      expect(plain).toContain(`${termFor("kind.fork", voice)} 0`);
      expect(plain).toContain(termFor("check.goToKey", voice));
      expect(plain).toContain(termFor("check.goToLayer", voice));
      expect(plain).toContain(termFor("check.goToCombo", voice));
    });
  });
});

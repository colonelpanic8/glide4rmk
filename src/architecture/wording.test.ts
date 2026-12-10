import { describe, expect, it } from "vitest";
import { TERMS } from "../ui/terms";
import { readSourcesUnder } from "./sources";
import { findLiteralTerms, isWordingChecked, termTexts } from "./wording";

const texts = termTexts({
  "section.morse": { technical: "Morse", friendly: "Tap patterns" },
  "fork.positive": { technical: "Positive output", friendly: "Becomes" },
});
const find = (code: string, file = "src/ui/a.tsx") => findLiteralTerms({ [file]: code }, texts).map((f) => `${f.line}:${f.text}`);

describe("the wording rule itself", () => {
  it("applies to production screens only, not the table or tests", () => {
    expect(isWordingChecked("src/ui/behaviors/BehaviorLibrary.tsx")).toBe(true);
    expect(isWordingChecked("src/ui/labels.ts")).toBe(true);
    expect(isWordingChecked("src/ui/terms.ts")).toBe(false);
    expect(isWordingChecked("src/ui/terms-lighting.ts")).toBe(false);
    expect(isWordingChecked("src/ui/terms-device.ts")).toBe(false);
    expect(isWordingChecked("src/ui/terms-keymap.ts")).toBe(false);
    expect(isWordingChecked("src/ui/terms-lighting.test.ts")).toBe(false);
    expect(isWordingChecked("src/ui/terms.test.ts")).toBe(false);
    expect(isWordingChecked("src/model/macros.ts")).toBe(false);
  });

  it("finds a term in JSX text, a prop, a menu label and a message, in either voice", () => {
    const code = [
      "const a = <h2>Morse</h2>;",
      'const b = <Tab label="Tap patterns" />;',
      'const c = { id: "x", label: "Becomes" };',
      'showToast("Positive output");',
      "const d = <span>{`Morse`}</span>;",
    ].join("\n");
    expect(find(code)).toEqual(["1:Morse", "2:Tap patterns", "3:Becomes", "4:Positive output", "5:Morse"]);
  });

  it("leaves literals that are never shown, and terms inside longer text", () => {
    const code = [
      'if (kind === "Morse") {}',
      'switch (kind) { case "Morse": break; }',
      'type K = "Morse";',
      'const m = { "Morse": 1 };',
      'const n = table["Morse"];',
      'const e = <Row key="Morse" data-testid="Morse" className="Morse" />;',
      'const s = "Morse slots in use";',
      "// Morse",
    ].join("\n");
    expect(find(code)).toEqual([]);
  });
});

describe("the app's own words", () => {
  it("come from useTerms on every screen, never written as a literal", () => {
    const found = findLiteralTerms(readSourcesUnder("src/ui"), termTexts(TERMS)).map(
      (f) => `${f.file}:${f.line}: "${f.text}" is ${f.term}; ask useTerms() for it`,
    );
    expect(found).toEqual([]);
  });
});

// What an Apply button says (todo 66): where its change goes, as the message
// after it does (ui/lighting/whereItGoes.ts): "Apply to the keyboard" when it is
// written at once (Live, or the lights while Settings' "RGB Apply" is on), "Add
// to the draft" when it waits for Send, "Apply to the layout" in a file.

import type { TermId } from "../terms";
import { useTerms } from "../terms";
import { useWhereItGoes, type LightingChange, type WhereItGoes } from "../lighting/whereItGoes";

const LABEL: Record<WhereItGoes, TermId> = {
  "rgb.onKeyboard": "apply.keyboard",
  "rgb.inDraft": "apply.draft",
  "rgb.inFile": "apply.layout",
};

/** The Apply label for a change: `controls` (the lights, background and effects) or `stored` (everything else). */
export function useApplyLabel(change: LightingChange): string {
  const term = useTerms();
  const where = useWhereItGoes();
  return term(LABEL[where(change)]);
}

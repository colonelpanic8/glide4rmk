// The one picker every behavior editor uses (a macro step, a tap pattern's
// action, a fork's key and outputs), as GLIDE's: what it sends now in plain
// words, then Pick Key filling the pane, with the modifier chips that add or
// remove a modifier on the current key, search, the layers with how they
// switch, your behaviors, and every key. It opens on the value: its tile
// bordered and scrolled to, its layer's way chosen.

import type { Action } from "../../../model/action-types";
import { PickKey } from "../../keymap/PickKey";
import type { Pick } from "../../keymap/pickKey";

/** What a slot that holds one action takes from a pick: never a whole key. */
const isAction = (pick: Pick): pick is Action => pick !== "Transparent" && !(typeof pick === "object" && "Morse" in pick);

export function BehaviorPicker({
  value,
  text,
  follow,
  wholeKey = false,
  allow,
  onPick,
}: {
  /** What it sends now; null when there is nothing to show (+ Add). */
  value: Pick | null;
  /** What it sends, in plain words (left out when there is no value). */
  text?: string;
  /** What is being edited (a step, a pattern, a fork's part): another one opens the picker on its value. */
  follow: string;
  /** Takes a whole key (a fork's key or output): Same as layer below and your tap patterns too. */
  wholeKey?: boolean;
  allow?: (pick: Pick) => boolean;
  onPick: (pick: Pick) => void;
}) {
  return (
    <>
      {text !== undefined && (
        <div data-testid="behavior-value" className="rounded-lg border border-line-strong bg-raised px-3 py-1.5 text-ui font-semibold text-ink">
          {text}
        </div>
      )}
      <PickKey
        compact
        fill
        scope={wholeKey ? "key" : "slot"}
        offer={{ keys: true, layers: true, behaviors: true }}
        allow={allow}
        current={value}
        follow={follow}
        onPick={(pick) => {
          if (wholeKey || isAction(pick)) onPick(pick);
        }}
      />
    </>
  );
}

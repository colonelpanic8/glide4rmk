// A profile's keys that can make it a hold (RMK's positional hold triggers),
// GLIDE's "Which keys can make it a hold" board: the whole keyboard fills the
// pane, each key showing what it does on the default layer, the chosen ones
// lit; a click toggles one. When the board's profile knows the hands, one
// click picks the other hand's letters and thumbs (or either hand's). Nothing is written here: the
// editor's Apply takes the keys with the timing, as one operation.

import { useCallback, useMemo } from "react";
import type { MatrixPosition } from "../../../model/action-types";
import type { KeyView } from "../../../model/keyboard";
import type { Hand } from "../../../model/boards/key-groups";
import { otherHandOf, sameKeys, toggledKey, typingKeys } from "../../../model/hold-triggers";
import { BoardWell, KeyboardCanvas, type KeyDecor } from "../../KeyboardCanvas";
import { Button } from "../../kit";
import { useWorkbench } from "../../state";
import { useTerms } from "../../terms";
import { useKeyText } from "../../useKeyText";
import { keysWord, useHoldKeysSummary } from "./holdKeysSummary";

const HANDS: Record<Hand, string> = { left: "Left", right: "Right" };

export function HoldTriggerKeys({
  profile,
  keys,
  onChange,
  boardDefault,
  others,
  capacity,
}: {
  /** The profile's slot; null for one not made yet (no key uses it). */
  profile: number | null;
  keys: readonly MatrixPosition[];
  onChange: (keys: MatrixPosition[]) => void;
  /** How many keys the board default lists. */
  boardDefault: number;
  /** How many entries the other profiles take. */
  others: number;
  capacity: number;
}) {
  const { bundle, state } = useWorkbench();
  const term = useTerms();
  const summary = useHoldKeysSummary();
  const { glyph } = useKeyText();
  const cols = bundle.caps.num_cols;
  const groups = bundle.boardProfile?.keyGroups;
  const chosen = useMemo(() => new Set(keys.map(({ row, col }) => `${row}:${col}`)), [keys]);
  const base = useMemo(() => state.want.layers[state.want.defaultLayer] ?? [], [state.want.layers, state.want.defaultLayer]);
  const full = others + keys.length >= capacity;

  const decorFor = useCallback(
    (key: KeyView): KeyDecor => {
      const action = base[key.row * cols + key.col];
      const face = action ? glyph(action) : undefined;
      const on = chosen.has(`${key.row}:${key.col}`);
      return { glyph: face?.text ? { ...face, dim: !on } : key.label ? { text: key.label, dim: true } : undefined, selected: on, disabled: !on && full };
    },
    [base, cols, glyph, chosen, full],
  );
  const toggle = (key: KeyView) => {
    const on = chosen.has(`${key.row}:${key.col}`);
    if (!on && full) return;
    onChange(toggledKey(keys, key));
  };
  const other = groups && profile !== null ? otherHandOf(state.want.layers, cols, groups, profile) : null;
  const hands: Hand[] = other ? [other] : ["left", "right"];
  const handButton = (hand: Hand) => {
    const wanted = groups ? typingKeys(groups, hand) : [];
    const label = other ? term("holdKeys.otherHand", { hand: HANDS[hand].toLowerCase() }) : term("holdKeys.hand", { hand: HANDS[hand] });
    const tooMany = others + wanted.length > capacity;
    return (
      <Button key={hand} data-testid={`hold-keys-${hand}`} aria-pressed={sameKeys(keys, wanted)} disabled={tooMany} reason={tooMany ? `${keysWord(wanted.length)} do not fit` : undefined} onClick={() => onChange(wanted)}>
        {label}
      </Button>
    );
  };

  return (
    <div data-testid="hold-keys" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 text-small text-faint">{term("holdKeys.hint")}</span>
        {groups && hands.map(handButton)}
        <Button variant="ghost" disabled={keys.length === 0} reason="None selected" onClick={() => onChange([])}>
          {term("holdKeys.clear")}
        </Button>
      </div>
      <div className="flex min-h-[260px] flex-1">
        <BoardWell model={bundle.model}>
          <KeyboardCanvas model={bundle.model} className="h-full w-full" decorFor={decorFor} onKeyPointerDown={toggle} />
        </BoardWell>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-small">
        <span data-testid="hold-keys-summary" className="text-ink">
          {summary(keys, boardDefault)}
        </span>
        <span className={full ? "text-warn" : "text-faint"}>{term("holdKeys.room", { used: others + keys.length, capacity })}</span>
      </div>
    </div>
  );
}

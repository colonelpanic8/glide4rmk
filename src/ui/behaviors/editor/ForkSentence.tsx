// The fork said as a sentence, as GLIDE's mod-morph builder says it: "When you
// press [key] with [Shift] held, it sends [this], otherwise [that]." Each key is
// a key face that opens its picker; the modifiers are chips, either side, named
// as the computer chosen in Settings names them.

import type { Fork } from "../../../model/action-types";
import { heldGroups, withHeldGroup, type ModifierGroup } from "../../../model/fork-draft";
import { MODIFIER_ORDER, modifierLook } from "../../keyface/modifiers";
import { useOs } from "../../preferences";
import { useTerms, type TermId } from "../../terms";
import { cx } from "../../kit";
import { ActionCap } from "./ActionCap";

export type ForkPart = "trigger" | "positive_output" | "negative_output";

export const FORK_PARTS: ReadonlyArray<{ id: ForkPart; term: TermId }> = [
  { id: "trigger", term: "fork.trigger" },
  { id: "positive_output", term: "fork.positive" },
  { id: "negative_output", term: "fork.negative" },
];

function PartCap({ fork, part, selected, onSelect }: { fork: Fork; part: ForkPart; selected: boolean; onSelect: (part: ForkPart) => void }) {
  const term = useTerms();
  const caption = term(FORK_PARTS.find((one) => one.id === part)!.term);
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={caption}
      title={caption}
      onClick={() => onSelect(part)}
      className={cx(
        "flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-1 transition-colors",
        selected ? "border-select bg-select/15" : "border-transparent hover:border-line-strong",
      )}
    >
      <ActionCap binding={fork[part]} size="lg" />
      <span className="text-caption font-semibold uppercase tracking-widest text-mute">{caption}</span>
    </button>
  );
}

export function ForkSentence({
  fork,
  selected,
  onSelect,
  onChange,
}: {
  fork: Fork;
  selected: ForkPart | null;
  onSelect: (part: ForkPart) => void;
  onChange: (next: Fork) => void;
}) {
  const term = useTerms();
  const os = useOs();
  const held = heldGroups(fork.match_any);
  const sideOf = (group: ModifierGroup) => held.find((one) => one.group === group)?.side;
  const cap = (part: ForkPart) => <PartCap fork={fork} part={part} selected={selected === part} onSelect={onSelect} />;
  return (
    <div data-testid="fork-sentence" className="flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-lg border border-line-soft bg-well/60 p-3 text-ui text-ink">
      <span>{term("fork.whenPress")}</span>
      {cap("trigger")}
      <span>{term("fork.withHeld")}</span>
      <span role="group" aria-label={term("fork.pickHeld")} className="flex flex-wrap gap-1.5">
        {MODIFIER_ORDER.map((group) => {
          const side = sideOf(group);
          const word = modifierLook(group, os).word;
          return (
            <button
              key={group}
              type="button"
              aria-pressed={side !== undefined}
              onClick={() => onChange({ ...fork, match_any: withHeldGroup(fork.match_any, group, side === undefined) })}
              className={cx(
                "h-8 cursor-pointer rounded-full border px-3 text-body font-semibold transition-colors",
                side !== undefined ? "border-accent bg-accent-dim/40 text-accent" : "border-line-strong text-mute hover:text-ink",
              )}
            >
              {side === "left" ? `Left ${word}` : side === "right" ? `Right ${word}` : word}
            </button>
          );
        })}
      </span>
      <span>{term("fork.held")},</span>
      <span>{term("fork.sends")}</span>
      {cap("positive_output")}
      <span>{term("fork.otherwise")}</span>
      {cap("negative_output")}
    </div>
  );
}

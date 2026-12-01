// The modifier chips above a key picker, as GLIDE's: which side, then one chip
// per modifier as this computer names it. On a picker editing a key they add or
// remove a modifier on that key; otherwise they arm it for the next key picked.

import { cx } from "../kit";
import { MODIFIER_ORDER, modifierLook, type Modifier } from "../keyface/modifiers";
import { useOs } from "../preferences";

/** The modifier chips: which side, then one chip per modifier as this computer names it. */
export function ModifierChips({
  side,
  onSide,
  lit,
  onToggle,
  onKey,
  compact,
}: {
  side: "left" | "right";
  onSide: (side: "left" | "right") => void;
  /** The modifiers shown on: those on the current key, or those armed for the next. */
  lit: ReadonlySet<Modifier>;
  onToggle: (modifier: Modifier) => void;
  /** Whether a chip changes the current key (else it arms the next key picked). */
  onKey: boolean;
  compact: boolean;
}) {
  const os = useOs();
  return (
    <>
      <div className="flex flex-col rounded-lg border border-line bg-raised p-0.5" title="Which side's modifiers">
        {(["left", "right"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onSide(value)}
            className={cx(
              "cursor-pointer rounded-md px-2 text-small font-semibold uppercase",
              compact ? "py-0" : "py-0.5",
              side === value ? "bg-hover text-ink" : "text-faint hover:text-mute",
            )}
          >
            {value === "left" ? "L" : "R"}
          </button>
        ))}
      </div>
      {MODIFIER_ORDER.map((id) => {
        const on = lit.has(id);
        const look = modifierLook(id, os);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            title={onKey ? `${on ? "Remove" : "Add"} ${look.word}` : `${look.word}: click it, then a key`}
            onClick={() => onToggle(id)}
            className={cx(
              "flex min-w-12 cursor-pointer items-center justify-center rounded-lg border px-2 font-bold transition-colors",
              compact ? "h-8 min-w-8 text-body" : "h-12 text-ui",
              on ? "border-accent bg-accent-dim/40 text-accent" : "border-line bg-raised text-mute hover:text-ink",
            )}
          >
            {look.symbol}
          </button>
        );
      })}
    </>
  );
}

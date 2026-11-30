// The parts every list that copies its rows shares (layers, combos,
// behaviors), drawn the same way in each, as GLIDE's PickBar and Paste
// buttons: the bar above a pick ("2 layers selected", Copy or Copied, ×), the
// list's own Paste button while the clipboard holds its kind, and the tint of
// a picked row (`listKeys.ts`, with Ctrl/⌘ C and V in a list).

import type { ClipKind } from "../../operations";
import { CloseIcon } from "../icons";
import { Button } from "../kit";
import { useTerms } from "../terms";
import { clipWhat, pasteLabel } from "./clipBar";
import { useHeldClip } from "./clipStore";

export function PickBar({ kind, count, copied, onCopy, onClear }: { kind: ClipKind; count: number; copied: boolean; onCopy: () => void; onClear: () => void }) {
  const term = useTerms();
  if (count === 0) return null;
  const what = clipWhat(kind, count, term);
  return (
    <div data-testid="pick-bar" className="flex items-center gap-2 rounded-lg border border-accent bg-accent-dim/30 py-1 pr-1 pl-3 text-small text-ink">
      <span className="min-w-0 flex-1 truncate font-semibold">{term("clip.picked", { what })}</span>
      {copied ? (
        <span className="px-1 font-semibold text-accent">{term("clip.barCopied")}</span>
      ) : (
        <Button className="h-6 px-2.5 text-small font-semibold" onClick={onCopy}>
          {term("clip.copyPicked", { what })}
        </Button>
      )}
      <button
        type="button"
        aria-label={term("clip.unpick")}
        title={term("clip.unpick")}
        onClick={onClear}
        className="flex size-6 cursor-pointer items-center justify-center rounded-md text-mute hover:bg-hover hover:text-ink"
      >
        <CloseIcon size={12} />
      </button>
    </div>
  );
}

/** The list's own Paste, while the clipboard holds what the list holds; `blocked`: why it cannot now. */
export function ListPaste({ kind, onPaste, blocked = null }: { kind: ClipKind; onPaste: () => void; blocked?: string | null }) {
  const term = useTerms();
  const held = useHeldClip();
  if (held?.kind !== kind) return null;
  return (
    <Button
      data-testid={`paste-${kind}`}
      onClick={onPaste}
      disabled={blocked !== null}
      reason={blocked ?? undefined}
      className="w-full border-dashed border-accent-deep py-2 font-semibold text-accent"
    >
      {pasteLabel(kind, held.count, term)}
    </Button>
  );
}

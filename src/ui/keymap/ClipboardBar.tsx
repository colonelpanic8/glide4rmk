// The clipboard bar over the keymap canvas, as GLIDE's (ui/keyMenu.jsx
// ClipboardBar): what is on the key clipboard (one key drawn as its face,
// several as a small picture of the board with the copied keys lit), the
// keyboard it came from, Copy for the selected keys or Copied when they are
// what is on it, Paste (pointing at it outlines where the keys land), Clear
// clipboard and close. Closed, it is a chip that still says what is on it,
// with its own Clear. Its words: clipBar.ts; what it holds: clipStore.ts.

import { useEffect } from "react";

import { profileById } from "../../model/boards/profiles";
import type { KeyboardModel } from "../../model/keyboard";
import { MiniBoard } from "../canvas/MiniBoard";
import { KeyPreview } from "../canvas/KeyPreview";
import { boardViewBox } from "../canvas/geometry";
import { keyFace } from "../keyface/keyFace";
import { useFaceContext } from "../keyface/useFaceContext";
import { ChevronDownIcon, CloseIcon, TrashIcon } from "../icons";
import { Button, cx } from "../kit";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import { clipBarWords, pictureKeys } from "./clipBar";
import { keyClipboard, useClipBarClosed, type HeldClip } from "./clipStore";

const SHELL = "flex items-center rounded-full border border-line-strong bg-panel/90 shadow-lg backdrop-blur";
const ICON_BUTTON = "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-mute hover:bg-hover hover:text-ink";

export interface ClipboardBarProps {
  held: HeldClip;
  /** How many keys are selected. */
  selected: number;
  /** The selected keys are what is on the clipboard. */
  copied: boolean;
  onCopy: () => void;
  onPaste: () => void;
  /** Pointing at Paste, or no longer. */
  onPreview: (on: boolean) => void;
}

/** What is on it, drawn: a key's face, or the board with the copied keys lit. */
function ClipPicture({ held, model, height }: { held: HeldClip; model: KeyboardModel; height: number }) {
  const { bundle, state } = useWorkbench();
  const face = useFaceContext();
  const lit = pictureKeys(held, bundle.boardProfile?.id ?? null);
  if (lit) {
    const box = boardViewBox(model);
    return (
      <span data-testid="clip-shape" className="block shrink-0" style={{ height, width: (height * box.w) / box.h }}>
        <MiniBoard tiny model={model} marked={(key) => lit.has(`${key.row},${key.col}`)} />
      </span>
    );
  }
  if (held.count > 1) return null;
  return (
    <span data-testid="clip-face" className="block shrink-0 rounded-md border border-line-strong bg-cap" style={{ height, width: height }}>
      <KeyPreview glyph={keyFace(held.clip.keys[0].action, state.morse, face)} />
    </span>
  );
}

export function ClipboardBar({ held, selected, copied, onCopy, onPaste, onPreview }: ClipboardBarProps) {
  const term = useTerms();
  const { bundle } = useWorkbench();
  const closed = useClipBarClosed();
  const words = clipBarWords({ held, selected, copied }, term);
  // A paste closes the bar while the pointer is still on Paste: the outline goes with it.
  useEffect(() => {
    if (closed) onPreview(false);
  }, [closed, onPreview]);
  const from = held.clip.board === null ? null : (profileById(held.clip.board)?.name ?? null);

  if (closed) {
    return (
      <span className={cx(SHELL, "gap-1 py-0.5 pr-0.5 pl-3")}>
        <button
          type="button"
          data-testid="clip-chip"
          title={term("clip.open")}
          onClick={() => keyClipboard.setClosed(false)}
          className="flex cursor-pointer items-center gap-2 text-body font-semibold text-ink"
        >
          <ClipPicture held={held} model={bundle.model} height={18} />
          {words.chip}
          <ChevronDownIcon size={12} className="text-mute" />
        </button>
        <button type="button" aria-label={term("clip.clear")} title={term("clip.clear")} onClick={keyClipboard.clear} className={ICON_BUTTON}>
          <TrashIcon size={14} />
        </button>
      </span>
    );
  }

  return (
    <div data-testid="clip-bar" className={cx(SHELL, "max-w-full gap-2.5 py-1 pr-1 pl-3 text-body text-ink")}>
      <ClipPicture held={held} model={bundle.model} height={30} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-semibold">{words.what}</span>
          {from && (
            <span data-testid="clip-board" className="shrink-0 rounded-full border border-line-strong px-1.5 text-caption font-semibold text-mute">
              {from}
            </span>
          )}
        </span>
        {words.uses && <span className="truncate text-caption text-mute max-sm:hidden">{words.uses}</span>}
      </span>
      <span className="h-6 w-px shrink-0 bg-line-strong" />
      {copied && selected > 0 ? (
        <span data-testid="clip-copied" className="flex h-7 shrink-0 items-center gap-1 px-1 text-small font-semibold text-accent">
          {term("clip.barCopied")}
        </span>
      ) : (
        words.copy && (
          <Button data-testid="clip-copy" className="h-7 shrink-0 px-3 text-small font-semibold" onClick={onCopy}>
            {words.copy}
          </Button>
        )
      )}
      <Button
        data-testid="clip-paste"
        variant="primary"
        className="h-7 shrink-0 px-3 text-small"
        disabled={words.pasteReason !== null}
        reason={words.pasteReason ?? undefined}
        onClick={onPaste}
        onPointerEnter={() => onPreview(true)}
        onPointerLeave={() => onPreview(false)}
        onFocus={() => onPreview(true)}
        onBlur={() => onPreview(false)}
      >
        {words.paste}
      </Button>
      <button type="button" aria-label={term("clip.clear")} title={term("clip.clear")} onClick={keyClipboard.clear} className={cx(ICON_BUTTON, "hover:text-danger")}>
        <TrashIcon size={15} />
      </button>
      <button type="button" aria-label={term("clip.close")} title={term("clip.close")} onClick={() => keyClipboard.setClosed(true)} className={ICON_BUTTON}>
        <CloseIcon size={13} />
      </button>
    </div>
  );
}

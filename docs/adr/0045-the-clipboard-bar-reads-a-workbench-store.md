# 0045. The clipboard bar reads a workbench store

**Status:** Accepted

## Context

GLIDE's clipboard bar shows what is on the clipboard over the canvas, with Copy and Paste side by side and the keys a paste would overwrite outlined (`docs/specs/magic-clipboard.md` in GLIDE). GLIDE keeps its clip in `localStorage`, so every tab shows it. GLIDE4RMK puts the clip on the system clipboard (ADR 0043), which the page cannot watch: it can only read it when pasting, and only with the browser's leave. What was copied lived in a ref inside `useKeyClipboard`, so nothing else could show it, and the copy and paste messages stayed in the canvas pill until something replaced them (`docs/details-and-clipboard-plan.md`, PR 7).

## Decision

- **What this workbench copied or pasted is a workbench store** (`ui/keymap/clipStore.ts`, `createWorkbenchStore`, ADR 0024): the clip, its text, how many keys, and the keys on this board it came from or landed on. The bar, the key menu and Ctrl/⌘ V read it; it ends with the workbench. Nothing goes in `localStorage`.
- **The system clipboard stays the clipboard.** A copy writes it as before; a paste reads it first and falls back to the store's text when the browser refuses. A clip copied in another tab or app shows on the bar only once it has been pasted here. Clear clipboard empties the bar and leaves the system clipboard alone.
- **The bar says what a copy did; a paste ends in a toast.** The copy's message is gone from the pill, a paste's result is `showToast`, and only a refusal goes to the pill, until the next copy or paste. Any paste closes the bar to a chip; the next copy opens it.
- **The outline comes from the paste's own plan** (`clipLanding`): pointing at Paste outlines exactly the keys `paste_keys` would write, and nothing when it would not land.

## Alternatives

- Keep the clip in localStorage, as GLIDE does: GLIDE4RMK keeps nothing there by hand, and the system clipboard already reaches other tabs.

## Consequences

- With a clip on the bar, the canvas hint gives way to it, as in GLIDE.
- Layers and combos on the clipboard (PR 5, 6) and another board's keys (PR 4) join the same store and bar.

## Kept true by

`src/ui/clipboard/ClipboardBar.click.test.tsx`, `src/ui/clipboard/clipBar.test.ts`

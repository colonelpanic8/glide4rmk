# 0046. One Magic Clipboard for everything, and Duplicate is Copy and Paste

**Status:** Accepted

**History:** Accepted. Replaces Duplicate in ADR 0019 (`duplicate_layer`) and ADR 0020 (`duplicate_behavior`).

## Context

GLIDE's Magic Clipboard copies keys, layers, combos and behaviors, or a group of one of those, with everything they use, and pastes them into the same layout or another; there is no separate Duplicate (`docs/specs/magic-clipboard.md`). GLIDE4RMK copied keys (ADR 0043) with a bar over the canvas (ADR 0045), and behaviors on a clipboard of their own (ADR 0020); layers and behaviors each had a Duplicate. RMK keeps layers in a fixed number of slots and combos in numbered slots without names (`docs/details-and-clipboard-plan.md`).

## Decision

- **One clipboard.** The workbench store of ADR 0045 (`ui/clipboard/clipStore.ts`) holds whatever was copied last, of any kind, and copying replaces it. The bar, every menu and list, and Ctrl/⌘ V read it; the system clipboard stays the clipboard. Behaviors' own clipboard is gone.
- **Texts by kind, each versioned.** Keys (`rynkbench/keys` 2, one key `rynkbench/key-action` 1) and behaviors (`rynkbench.behaviors` 1) keep their texts; layers (`glide4rmk/layers` 1) and combos (`glide4rmk/combos` 1) are new (`model/clip-groups.ts`). `readClip` (`operations/clips.ts`) reads any of them; ours from another version is refused with GLIDE's words; a part out of shape reads as nothing.
- **Layer references by name.** A layer or combo clip keeps the copied keyboard's layer names: a reference to a copied layer goes to its copy, another to the layer here with that name, and a key naming a layer this keyboard lacks is emptied and counted in the toast.
- **A layer is pasted as a new layer** after the last one, under its name or the first free `Name 2`, never over another (as GLIDE), refused whole when there is no room. It brings its keys, encoders, own lights, wake bit and the combos only on the copied layers, which join an identical combo here rather than take a slot. Not its conditional lighting (status lights are rules and stay where they are, ADR 0035), not lighting built into the firmware, not pointing settings.
- **A combo stored once per layer is one combo on the clipboard**, on all its layers. A combo with the same keys and action already here means it came from this keyboard: it is pasted as a copy and opens in the combo editor for other keys; several at once are refused. Elsewhere a combo whose keys already do something on its layers is skipped and said.
- **Layers and combos only onto the same board** (key numbers mean other keys elsewhere); behaviors go to any keyboard.
- **Each paste is one operation** (`paste_layers` through the layer-structure path on a fresh read, `paste_combos`, `paste_behaviors`): judged whole by Guard, one Undo step, in Draft until Send. `io` now passes an operation's notes back, so the toast says what was pasted, renamed, emptied or skipped.
- **Groups in the lists.** Ctrl/⌘-click picks rows in the layer, combo and behavior lists (`ui/clipboard/usePick.ts`), one pick per list, tinted the same in each, with a bar that counts them. In a list (`data-clip-list`), Ctrl/⌘ C and V are the list's, not the canvas's.
- **Duplicate goes.** Copy, then Paste, makes the copy: `duplicate_layer`, `duplicate_behavior`, `io.duplicateLayer` and `planLayerDuplicate` are removed.

## Alternatives

- A clipboard per kind and a Duplicate beside it (the state before): two ways to do one thing.

## Consequences

- A Paste for one kind while the clipboard holds another is greyed or refused, saying where that goes ("paste them under the layer list").
- Duplicate copied a layer's conditional lighting; a pasted layer does not.
- Behaviors that come with layers or combos are reused or copied as keys' are (ADR 0043), but a copied tap pattern's own layer references are not yet followed by name, and behaviors carried for a combo that is then skipped stay.
- Left: another board's keys (PR 4) and Paste style (PR 8).

## Kept true by

`src/ui/clipboard/magic-clipboard.click.test.tsx`, `src/operations/clips.test.ts`, `src/operations/paste-layers.test.ts`, `src/operations/paste-combos.test.ts`

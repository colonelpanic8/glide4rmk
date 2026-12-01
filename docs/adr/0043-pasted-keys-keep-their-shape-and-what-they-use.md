# 0043. Pasted keys keep their shape and what they use

**Status:** Accepted

## Context

The key clipboard copied one key's action (`rynkbench/key-action` v1). GLIDE's Magic Clipboard copies a group of keys that keeps its shape when pasted, with every behavior the keys use (`docs/specs/magic-clipboard.md` in GLIDE). RMK has no behavior names, only numbered slots with fixed room, and a layout has no identity a clip could name, so "the same layout" cannot be told by an id as GLIDE's `uuid` does. ADR 0042 gave the slot mappers that keep pasted behaviors pointing at one another; this is the key clipboard's use of them (`docs/details-and-clipboard-plan.md`, PR 3).

## Decision

- **Clip version 2** (`model/clip.ts`, kind `rynkbench/keys`): the board's profile id, each key's action and its place relative to the top-left copied key, and the tap patterns, macros and profiles the keys use, and what those use, each with the slot it was copied from, its name and description, and a profile's hold-trigger positions. Version 1 is still read, as one key.
- **Rows and columns come from the board's key groups** (`model/key-grid.ts`, `model/boards/`): main keys by matrix row and by the matrix columns that hold one, so the halves sit side by side; thumb keys by hand and thumb number, landing on the hand the group lands on. A board without groups is its matrix. No board is named outside its profile.
- **One operation pastes, one key or many**: `paste_keys` (`operations/paste-keys.ts`). All or nothing: a key off the keyboard, a missing slot or too little macro space refuses the whole paste with what is wrong. Guard judges it once and it is one Undo step; in Live it goes through Send's path, not the one-key write.
- **Reuse means identical.** A copied behavior is reused when the layout holds it unchanged — the slot it came from first, then any slot of its kind — after the behaviors it uses are placed (macros that run one another in a circle are copied together); a profile also needs the same hold-trigger positions. Otherwise it is copied into the first free slot under a free name. Pasted into its own layout, untouched behaviors are therefore the same ones; one edited since the copy is copied, as the clip still holds the old one.
- **Another board's keys wait for PR 4.** A group copied on another board is refused; one key pastes anywhere, as v1 did. Hold-trigger positions travel only to the same board.

## Alternatives

- One key at a time (clip version 1): no shape, nothing it uses.

## Consequences

- Copy takes every selected key; Ctrl/⌘ V and the key menu paste on the key pointed at, and the pasted keys are selected after. The menu says how many (`clip.*` terms).
- Combos, layers, another board's keys, the clipboard bar and Paste style build on the clip and the grid (PR 4 and on).

## Kept true by

`src/model/clip.test.ts`, `src/model/key-grid.test.ts`, `src/operations/paste-keys.test.ts`

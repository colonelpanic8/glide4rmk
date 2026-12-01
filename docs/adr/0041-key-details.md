# 0041. Key details: one report, three views

**Status:** Accepted

## Context

GLIDE's key menu has "Show details…": a read-only window with everything about one key (what it does, the behaviors it uses, its combos, what reaches its layer, its light), to read or copy for support or a note, in three tabs: Friendly (Markdown), ZMK keymap (DTS) and JSON. GLIDE4RMK's key menu had nothing like it, and the facts were spread over the key editor, the hover card and All your behaviors.

## Decision

- **One report, built without a screen.** `workbench/key-report.ts` `buildKeyReport(state, cols, place)` gives the key as plain data: its layer by name, row, column, address and offset; its action and slots; its timing; the layers it turns on; the behaviors it uses (tap pattern, macro, profile, through the reference graph; the forks whose trigger it is); the combos it is in on its layer; the keys and combos that reach its layer; its light from the layer's draft. It is tested on TailorKey.
- **Three views, as GLIDE's.** Friendly words the report in the app's voice (`ui/keymap/keyDetailsText.ts`; Markdown on Copy, sections formatted in the window). RMK shows the key as the layout file writes it: its token, then the profile, tap pattern, fork, macro and combo tables it uses, cut from the file a save would write now (`workbench/key-report-file.ts`, `config/toml-fragment.ts`); the board's document tools render it, so it is exactly what Save writes. A board without a layout file shows Rynk's value in RMK's own notation (`model/rynk-notation.ts`). JSON is the report with the wire values.
- **It opens in the voice the app speaks:** Friendly in the friendly voice, RMK in the technical one.
- **Read-only, and the system clipboard.** Copy puts the view on show on the system clipboard; it never touches the key clipboard or the layout.
- Tables are found by their place in the file: tap patterns and macros by slot (the renderer writes every slot up to the last), combos and forks by their place among the filled ones. A test on TailorKey pins this; if the renderer changes, that test fails before the window shows the wrong table.

## Alternatives

- Leave the facts where they are, in the key editor, the hover card and All your behaviors: nothing to read or copy whole.

## Consequences

- The key's menu has Show details…; layers, combos and behavior rows can take the same three views from builders of their own (`docs/details-and-clipboard-plan.md`). GLIDE has details only on keys.
- The RMK view renders the whole layout file while the window is open. On a layout that does not render (an incomplete read), it falls back to Rynk's value.
- GLIDE's Notes section (what "Check my layout" says about the key) waits for those checks.

## Kept true by

`src/workbench/key-report.test.ts`, `src/workbench/key-report-file.test.ts`, `src/ui/keymap/KeyDetails.click.test.tsx`

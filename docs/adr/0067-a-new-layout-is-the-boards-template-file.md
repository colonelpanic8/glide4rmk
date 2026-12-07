# 0067. A new layout is the board's template file

**Status:** Accepted

## Context

"New Glove80 layout" and "New Go60 layout" on the start screen opened the offline board with no file, and the offline board generated a layout: the board's base layer and five transparent layers (`defaultLayers`, `NEW_CONFIG_LAYERS` in `session/offline/board.ts`). The six layers took the board's stock labels, so layer 2 was named Magic and held nothing; the lights woke on it, and there were no status lights, no scene cells, no Magic keys. Saving it and opening the file again gave a layout with three to five fewer layers than the one on screen. MoErgo's default layout, with its Magic layer and status lights, already exists as a file for each board.

## Decision

- **A new layout is a layout file: the board's template, on its profile** (`documents.newLayout`, `model/boards/profile.ts`). The files are `model/boards/new-layouts/glove80.toml` and `go60.toml`, bundled as text (`model/boards/new-layouts.ts`, Vite's `?raw`); nothing outside `model/boards/` names them (ADR 0037). The start screen offers a new layout for each board that has one (`NEW_LAYOUT_BOARDS`, `config/document-board.ts`).
- **New opens the template as Open opens a file** (`openOfflineLayout`, `session/offline/document.ts`, which `App.tsx` runs for both): the same parse, board, catalog and lights. The workspace is named `untitled-<board>.toml` and keeps the template's text, so Save offers `untitled-<board>-glide4rmk.toml` and an untouched new layout saves as the template, byte for byte.
- **The offline board with no file is the board's new layout** (`offlineBoard`, `session/offline/board.ts`): one meaning of "a new layout" everywhere. The generated layers (`defaultLayers`, `NEW_CONFIG_LAYERS`) and the Go60 template's own legend layers are gone; `openOfflineDocument` always takes a file's text.

## Alternatives

- Keep generating, with a Magic layer and its lights built from the profile's Magic layer table: a second description of what MoErgo's file already says, and one that drifts from it.
- Fetch the templates when New is clicked: a new layout would need the network, and a bad fetch would open nothing.

## Consequences

- A new layout has MoErgo's layers, names, timing, lights and Magic layer. Opening it is not a change: nothing to undo, nothing in the draft.
- Its Magic layer binds RMK keys MoErgo JSON has no name for (`BL_UP`, `BL_DOWN`, `BL_TOGG`, `MAINT_LOCK_TOG`), so a new layout saves as TOML; Save as MoErgo JSON says which keys stop it and writes nothing (ADR 0036), as for the Magic fixtures.
- Changing what a new layout is means changing a file, not code; Guard's round trip covers it (`saved-files.test.ts`).
- Tests that open the offline board without a file get the new layout; a test that needs a layout MoErgo JSON can hold opens the `plain` fixture.

## Kept true by

`src/ui/new-layout.click.test.tsx` (each New button opens its template as the file opens, nothing to undo or send, Save writes it back byte for byte), `src/session/offline/document.test.ts`, `src/workbench/saved-files.test.ts` (a new layout on each board)

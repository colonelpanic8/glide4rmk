# 0047. Open without a keyboard opens the file in place of the open one

**Status:** Accepted

**History:** Accepted. Narrows ADR 0023: a file import is a commit only into a connected keyboard.

## Context

With a layout open and no keyboard connected, Open imported the file into the open layout (ADR 0023). The open layout runs on an offline board whose capabilities are built from that layout: `num_layers` is the open file's own layer count (`session/offline/board.ts`). So `readImport` measured the new file against the old one, and a 9-layer file (TailorKey) over a 3-layer one was refused with "this keyboard supports 3", while the same file opened from the start menu, which builds a new offline board from the file itself. The limit was never a keyboard's: it was the previous file's.

## Decision

- **Without a keyboard, Open opens the file as the start menu does.** The app shell loads it on its own board (`App.tsx`, `loadOffline`, shared by the start menu) and the workbench takes its place; the old offline session is closed. The workbench gets this as `onOpenFile`, and `useDocumentTransfer` uses it when the session is offline (`OpenFile`, `ui/transfer-actions.ts`).
- **It asks first when the open layout was changed** (its history is not empty): the file takes its place, and what was not saved is lost. A file that will not open is reported and the open layout stays.
- **With a keyboard connected, Import stays a commit** (ADR 0023) and the keyboard's real limits stand. A file with too many layers is refused before anything changes, and the message names the layers that do not fit and how many to delete (`layersThatDoNotFit`, `config/transfer.ts`).
- A file for the other board now opens on its own board offline, as from the start menu, instead of being converted onto the open one. Converting stays what Import into a keyboard does, and what Save's migration offers.

## Alternatives

- Import into the open layout (ADR 0023): the offline board's size is the open file's, so a larger file was refused.

## Consequences

- Opening a file offline is not an Undo step: Undo starts over with the new file, as after the start menu.
- The offline import path in `useDocumentTransfer` remains only for a workbench without the shell's `onOpenFile` (tests mounted without it).
- Not done: offering to import only the layers that fit; dropping layers can leave keys that switch to a layer that is gone, so it would need Guard's judgement and a choice of which layers.

## Kept true by

`src/ui/open-file.click.test.tsx`

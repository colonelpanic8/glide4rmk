# The draft

What you want, beside what the keyboard holds; the history; and when a change reaches the keyboard. Decisions: ADR 0010, 0018, 0022. How it is written: [sync.md](sync.md).

## What it promises

- **Two pictures.** `state.base` is what the keyboard (or the file) held at the last read, item by item: a full read, a send's read-back, a refresh, a topic, or a Live write's answer. `state.want` is what you want, stored as one `KeyboardImage` (ADR 0058); every edit, commit, Undo and read sets it through `withWant(state, image)` (`src/workbench/draft/base.ts`), which keeps it to what the keyboard keeps. Screens and the core read `state.want`, `state.base`, or a selector in `src/model/wanted.ts` where the image's shape is not the screen's (layer names a keyboard may not keep, the used morse profiles, the lighting reports with the wanted values over them). The lighting reports (`lightingState`, `lightingOutputMode`, the extension, the parameter list) are what the keyboard last said; read the wanted values only through those selectors.
- **The draft is the difference,** item by item (`draftOf`); nothing is staged beside it. The chip's count, Review & send's groups and each group's Discard read it (`src/workbench/draft/changes.ts`).
- **A layer change is one change** (ADR 0062). A move, delete or add is read from the two pictures, matching layers by name (`src/workbench/draft/layer-change.ts`). What it only rewrote (keys on any layer, combos, tap patterns, forks, macros, settings and lights that name a moved layer) is counted with it. Discarding it sets those back and maps every other drafted item back through it, so nothing names a slot a layer was moved to. Discarding another group while it stays gives the keyboard's value on the new order (`discardValues`, `io.discard(group)`).
- **What a draft was based on** is kept only for drafted items the keyboard changed since (`state.basedOn`, `withBase`), for Send's three-way check.
- **One commit, one Undo step.** `commitImage` (`src/workbench/apply.ts`) records a commit as patches (items before and after) and the layout notes it changed (labels, add-on modules); the history keeps 100 (`src/workbench/draft/history.ts`). Undo commits the inverse through Guard and the mode, like any edit; in Live it puts the keyboard back.
- **Draft or Live.** A keyboard starts in Draft: changes wait for Send. In Live a commit goes at once through Send's path, all or nothing; Paint, rules and pointing go 600 ms after the last change, without asking, and a clash with the keyboard waits for an explicit Send (`src/ui/draft/DraftKeeper.tsx`, `liveSendDue` in `src/workbench/draft/selectors.ts`). Live cannot be turned on while the draft has changes.
- **Screens edit the draft through `io`:** Paint and erase (`paintLights`, `setLayerLights`), the rules and pointing being edited (`setRules`, `setPointing` and their resets), dropping (`discard`) and putting back a kept draft (`restoreDraft`) are in `src/workbench/io-drafts.ts`. Each refuses an edit for a surface the keyboard lacks, so a board without lighting or pointing never gets one in its draft (`io-drafts.test.ts`). No screen dispatches an edit (`src/architecture/dispatching.ts`, baseline empty).
- **Nothing lost.** The draft is kept in this browser per keyboard (`SETTING_KEYS.draft`) and offered back on the next connect; closing the page with changes asks first.
- **Try out is outside all of it:** never in the draft, the history or Send (`src/workbench/io-try-out.ts`).
- **So are device settings** (ADR 0056): Bluetooth profiles, Follow the cable, the split link's latency, reboot and wipe go at once in both modes through `src/workbench/io-device.ts`; no layout keeps them.

## Files

| File | Job |
|---|---|
| `src/workbench/draft/base.ts` | `withWant`, `withBase`, `draftOf`, `draftWithBasis` |
| `src/model/wanted.ts` | What you want as the screens read it, where the image's shape is not theirs |
| `src/workbench/draft/changes.ts` | The draft as the review lists it, what a discard sets, and the draft as kept in the browser |
| `src/workbench/draft/layer-change.ts` | A layer change in the draft: its slot mapping, and what it only rewrote |
| `src/workbench/draft/history.ts` | Commits as patches; Undo and Redo |
| `src/workbench/draft/send.ts` | Send, and Live's own send (`UNATTENDED`) |
| `src/workbench/draft/selectors.ts` | What is waiting; whether Undo may travel |
| `src/workbench/apply.ts` | `commitImage`, `applyOperation` |
| `src/ui/draft/useDraft.ts`, `DraftKeeper.tsx`, `ConnectionChip.tsx`, `ReviewWindow.tsx` | The hooks, the kept draft, the chip and the review window ([ui/review-and-send.md](ui/review-and-send.md)) |

## Tests

`src/workbench/draft/changes.test.ts`, `layer-change.test.ts`, `want.test.ts`, `history.test.ts`, `send.test.ts`, `settings.test.ts`; `src/workbench/apply.test.ts`; `src/ui/draft/DraftKeeper.click.test.tsx`, `Send.click.test.tsx`, `ReviewWindow.click.test.tsx`, `ConnectionChip.test.tsx`.

## Known limits

- A layer change in the draft is told from the two pictures by the layers' names; where a keyboard holds two layers with the same name, the first unmatched one is taken (ADR 0062).

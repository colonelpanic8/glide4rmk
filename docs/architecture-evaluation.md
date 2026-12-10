# Architecture evaluation

Does GLIDE4RMK's architecture do what `ARCHITECTURE.md` says it does, and what would a critical reviewer flag? Each idea is judged against the code, with the file that shows it. The numbers are in one dated section at the end, so the judgement stays true while the numbers age. What to do about it is in `todo.md`; this page only says why. A point a pull request settled says which one.

## Verdict

The architecture holds where it matters most: every bulk change is a pure operation judged once by Guard and committed as one Undo step, every write to the keyboard (Send, each Live edit, the condition rules, imports, Undo in Live) reads fresh, writes only the difference and reads it back, and the layer rules are tests whose baselines are now empty. Its centre holds too since ADR 0058: the state stores both pictures, `base` and `want`, as images (#113, #114, todo 15). The rest of what was open on 1 December is settled: Live's second way to the keyboard is gone (#96, #97), the Device screen's writes are decided and go through `io` (#101), every screen asks capabilities (#90, #92), and the session has contract tests (#98, #103).

## The ideas, one by one

### 1. Two pictures, and a change is the difference (ADR 0018, 0058) — kept (todo 15)

Kept: Review & send, Send and Undo work from `base` and what you want as two `KeyboardImage`s (`workbench/draft/send.ts`, `workbench/draft/changes.ts`). Every commit is one history step of patches (`model/history.ts`); since #97 a single Live edit is a commit too (`commitValues`, ADR 0055).

What you want is stored: `state.want` is a `KeyboardImage` beside `state.base` (ADR 0058), and the twenty-one fields and three drafts that held it are gone, with the translation both ways. `draftOf` memoises on the two images. Screens read `want`, or a selector in `model/wanted.ts` where its shape is not theirs. A new keyboard item no longer touches the state, the reducer or a translation: it is the image, its read (and one line of `imageOfBundle`, since the connect snapshot is still flat), a planner and a writer. Left: the connect bundle still names each item; it could carry an image.

### 2. One way to the keyboard (ADR 0012, 0021, 0055, `docs/specs/sync.md`) — kept (#96, #97, #101)

Send, every commit in Live, each single Live edit (a key, an encoder, a slot, behavior timing, the default layer, the lighting controls; #97), the condition-rule table (`set_rules`, #96), Undo and Redo in Live, Live's own send and RGB Apply go through `planSync` and `writePlan` and read back. The plan's order keeps the keyboard usable if writing stops: a macro region that reworks a macro it keeps goes before the keys that run it (#124). `src/architecture/live-writes.test.ts` fails on a new `session.…set…(` call in `workbench/io-*.ts`; it excepts only the try-out lights (the overlay, never stored) and `io-device.ts`.

The Device screen's Bluetooth, automatic switching and split latency are device settings, not the layout: they skip the draft by decision (ADR 0056, #101) and go through `io` (`workbench/io-device.ts`). What `ui/` still calls on the session is reads only: the matrix poll, the device card's status reads and the topic subscriptions in `ui/Workbench.tsx`.

### 3. A change is a named, pure function (ADR 0019, 0020, 0031) — kept

`operations/catalog.ts` lists every bulk change; each is image in, image out, and imports nothing that writes (`src/architecture/boundaries.ts`, rule for `operations/`). Flows call the same catalog (`operations/flows/`, ADR 0025). The condition rules' Apply is the `set_rules` operation since #96, so no panel is left outside it. A file import is a commit, not an operation, by decision (ADR 0023).

### 4. A guard that understands the layout (ADR 0011, 0036, 0044) — kept for what it judges

Every key and slot write passes `ui/guard/guardIo.ts`; a commit is judged whole by `guardJudge`, and `makeIo` judges with Guard unless a test asks otherwise (#88); a saved file is read back before it is written (`config/saved-check.ts`), and so is the layout the crash screen offers to download (#128, ADR 0060). The reference graph (`domain/sources.ts`) has rows for keys, encoders, combos, forks, morse slots and macros. Paint, erase and the rule drafts go through `io` since #93 (`dispatching.baseline.json` is empty). Guard has no lighting rules today. Guard's io wrapper is in `workbench/guard-io.ts` (#117), with a plain voice for a caller with nobody to ask; the screen gives it words and questions.

### 5. Layers that cannot lean the wrong way (ADR 0001, 0017) — kept above `sync/`, a set below

The tests enforce: nothing below `ui/` imports it; `operations/` imports only pure layers; screens never import a transport, a simulated board or the wire package (`src/architecture/boundaries.test.ts`; the baseline is empty since #94).

Below `sync/` the layers are a set, not a stack: 8 files in `model/` import types from `session/`, and the offline boards in `session/offline/` parse files with `config/`. `ARCHITECTURE.md` now draws them so.

### 6. What a screen offers comes from capabilities (ADR 0002) — kept (#90, #92)

Every screen asks the capability set or an `offer()`, never a raw firmware field; `probing.baseline.json` is empty, and board presets are offers with their conditions. ADR 0002 and 0003 say Accepted.

## What a critical reviewer would raise

1. **State shape.** 28 top-level state fields (48 before ADR 0058) and 49 action kinds (`model/workbench-state.ts`); #100 dropped the optimistic Live write actions and `state.pending`. Groups: `base`, `want`, `device`, `busy` (ADR 0032, 0058). The lighting reports still sit flat beside them, read through `model/wanted.ts`.
2. **`ui/` is half the code.** 25,300 of 52,300 lines. Most is presentation. The Behavior Library's rows are built in `workbench/` since #95; Guard's io wrapper and the Live view's compositor moved out (#117); key addresses (`model/key-address.ts`), offered layer-switch kinds (`model/layer-kinds.ts`) and the action catalog (`model/action-catalog.ts`) moved out too (#158), while the remaining screen-wording and widget-state helpers explain in their headers why they stay in `ui/` (todo 50). Risk: logic that WebMCP or a Flow would need is reachable only through React.
3. **The simulated board is a second firmware.** Settled in part: one contract suite (`session/contract.ts`) runs on every simulated board and, by hand with a flag, on a real keyboard (#98, #103). It has already caught the simulation differing: it kept the prior-idle time twice, with two values, so a file round-trip changed it (#126; promise `prior-idle-once`). Still open: nothing runs against hardware in CI, and the browser smoke (`tests/e2e/smoke.spec.ts`) runs on the same simulation (todo 22).
4. **The vendored WASM.** Two clients (`rynk-wasm`, `moergo-config-wasm`) are built by Nix from a flake with local patches (ADR 0033), never committed, and fetched from a CI branch by `scripts/setup-session.sh`. The supply chain is sound (keyed by the flake's hash) but single-sourced: a session or a contributor without that branch or Nix cannot run a test. They are 3.4 MB of the page, with jq another 0.8 MB.
5. ~~**Live writes that bypass `sync/`.**~~ Settled by #96 and #97 (idea 2).
6. ~~**Encoders and triggers in the graph.**~~ Settled: encoders are rows (`domain/sources.ts`), and a combo's or a fork's trigger is neither a use of a behavior (ADR 0053) nor a way to a layer (ADR 0061, #130); reachability, Guard and the usage report read the same `activators`.
7. **Wording coverage.** The guard (`src/architecture/wording.ts`) stops a word the table holds from being written into a screen, but 9 of 24 screens are only partly in the table (`docs/wording.md`; #102 moved more), so the two voices are uneven (todo 42).
8. ~~**Three files the size rule exempts.**~~ Settled by #104, #105, #106: the condition rules panel, the protocol core and the simulated board are split by topic. One file stays on the list, `session/mock/glove80.ts` (625, generated-like board data).
9. **One 1 MB chunk.** The main bundle is 1,059 kB (324 kB gzip); Flows' scripts are split, jq and the screens are not (todo 21).
10. ~~**Tests are slow to run for one change.**~~ Settled by #116 (ADR 0059): pauses run on a fake clock, the simulated board answers without timers, `npm run t:related` runs only the tests a change reaches, and no test reaches the network (`src/test/setup.ts`).

## What is better than a reviewer would expect

- The architecture is tested, not described: boundaries, probing, dispatching, Live writes, board facts, wording, modifiers, file size, the docs and the ADR index are each a test, and every baseline is empty (`src/architecture/`).
- Every screen opens on every simulated board (`ui/every-screen.test.tsx`), and screens are clicked through the real reducer, `io` and Guard (`src/test/mount.tsx`, ADR 0030).
- A change is small: the last 30 commits touched a median of 10 files.

## Measurements (7 December 2026, `master` at `d25b0b3`; 2 cores, Node 22)

| | |
|---|---|
| Lines (non-test) | `ui/` 25,255 (217 files); `model/` 8,917; `session/` 7,346; `workbench/` 3,776; `operations/` 2,932; `config/` 1,298; `sync/` 799; `domain/` 744; `capabilities/` 400; `layers/` 310; `firmware/` 225; total 52,292 |
| Biggest files | `session/mock/glove80.ts` 624; `ui/keymap/LayerPointing.tsx` 482; `session/mock/lighting.ts` 477; `session/link-lighting.ts` 476; `session/link-lighting-reads.ts` 472 |
| Baselines | wire-package imports in `ui/` 0; screens dispatching edits 0; raw firmware field reads 0 |
| Direct session calls | `workbench/io-*.ts` 53 (reads, the try-out overlay and device settings); `ui/` 5 files, reads only |
| A new keyboard item | `autoMouseLayers` is named in 18 non-test files: 8 essential (`sync/` 5, `session/` 3), 5 for reading and writing files (`config/` 2, `layers/`, `workbench/open.ts`, `workbench/draft/changes.ts`), and 5 that thread it through the state in 7 places (the state's field and the bundle's, the initial state, the translation both ways and its field list, the test board). After ADR 0058 (#113–#115): 17 files, and 3 places outside the essential ones (the bundle's field, one line of `imageOfBundle`, the test board) |
| Tests | 262 files, 2,576 tests; 119 s wall, 52 s in tests; the 29 `*.click.test.tsx` files take 28 s of it; slowest `ui/draft/DraftKeeper.click.test.tsx` 3.4 s, `workbench/io-try-out.test.ts` 3.4 s |
| `tsc -b` / `oxlint` / `vite build` | 11 s / 0.3 s (15 warnings, all `only-export-components`) / 0.7 s |
| CI | Checks on a pull request about 1.5 min; deploy about 1.7 min, with `tsc -b` and the tests before it |
| Bundle | main chunk 1,059 kB (324 kB gzip); WASM: `moergo_config_wasm` 1.9 MB, `rynk_wasm` 1.5 MB, jq 0.8 MB |
| A recent change | #107 (key groups the person marks): 38 files, across `ui/` 8, `workbench/` 5, `config/` 4, `model/` 3, `operations/` 1, the rest tests and docs |
| Commits | last 30 without merges: median 10 files, p75 17, max 77 |

To measure again: lines with `wc -l` over each folder without tests; tests with `npx vitest run --reporter=json`; CI with `gh api repos/moosylog/glide4rmk/actions/runs`; the bundle with `npx vite build`; a new keyboard item with `rg -l autoMouseLayers src --glob '!*.test.*'`.

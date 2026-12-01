# Architecture evaluation

Does GLIDE4RMK's architecture do what `ARCHITECTURE.md` says it does, and what would a critical reviewer flag? Each idea is judged against the code, with the file and line that shows it. The numbers are in one dated section at the end, so the judgement stays true while the numbers age. What to do about it is in `todo.md`; this page only says why.

## Verdict

The architecture holds where it matters most: every bulk change is a pure operation judged once by Guard and committed as one Undo step, Send writes only the difference and reads it back, and the layer rules are tests that fail the build. It is weakest at its own centre: "two pictures" is true of Send but not of the state, which keeps what you want in about thirty separate fields that `wantOf` assembles on demand. Live still has a second way to the keyboard, one `session.*` call per control, that skips the fresh read and the three-way check. Capabilities decide what lighting and pointing screens offer, but 46 reads of raw firmware fields in 13 screens decide the rest. None of this is hidden: each gap has a guard with a baseline that can only shrink, and each is a todo item.

## The ideas, one by one

### 1. Two pictures, and a change is the difference (ADR 0018) — partly kept

Kept: Review & send, Send and Undo work from `base` and what you want as two `KeyboardImage`s (`workbench/draft/send.ts`, `workbench/draft/changes.ts`). Every commit is one history step of patches (`model/history.ts`).

Leak: what you want is not stored. `WorkbenchState` (`model/workbench-state.ts:212`) keeps it as fields beside the base: `layers`, `encoders`, `combos`, `morse`, `forks`, `macroOps`, `behavior`, the lighting tables, plus three drafts of their own (`layerDrafts`, `pointingDraft`, `runtimeConditionalDraft`). `wantOf` and `withWant` (`workbench/draft/want.ts`, 282 lines) translate in both directions. So a new keyboard item still touches the image, a state field, `initial-state.ts`, both directions of `want.ts`, reducer cases, a planner and a writer; three of those are essential.

### 2. One way to the keyboard (ADR 0012, 0021, `docs/specs/sync.md`) — partly kept

Kept: Send, every commit in Live (operations, `io.writeKeys`, layer moves, imports), Undo and Redo in Live, Live's own send and RGB Apply (`workbench/realtime.ts`) go through `planSync` and `writePlan` and read back.

Leaks, all in Live, each a single call through the session without a fresh read or the three-way check:
- one key and an encoder: `workbench/io-keys.ts:34`, `:84`;
- a combo, morse or fork slot and behavior timing: `workbench/io-settings.ts:68–71`, `:81`;
- the default layer: `workbench/io-layers.ts:97`;
- the lighting controls: `workbench/io-lighting.ts:82`, `:109`, `:118`, `:153–161`;
- the whole condition-rule table, in both modes: `workbench/io-lighting.ts:90` (`conditionalScenes.replace`), from `ui/lighting/ConditionalRulesPanel.tsx:987`;
- the Device screen calls the session itself (`ui/device/BleCard.tsx`, `SplitLatencyCard.tsx`, `AutoSwitchToggle.tsx`); these are device settings, not the layout, so a direct call is defensible but undocumented as such.

A change made on the keyboard elsewhere is noticed by Send and overwritten by these.

### 3. A change is a named, pure function (ADR 0019, 0020, 0031) — kept

`operations/catalog.ts` lists every bulk change; each is image in, image out, and imports nothing that writes (`src/architecture/boundaries.ts`, rule for `operations/`). Flows call the same catalog (`operations/flows/`, ADR 0025). The one panel that does not use it is the condition rules' Apply (idea 2). A file import is a commit, not an operation, by decision (ADR 0023).

### 4. A guard that understands the layout (ADR 0011, 0036, 0044) — kept for what it judges

Every key and slot write passes `ui/guard/guardIo.ts`; a commit is judged whole by `guardJudge`; a saved file is read back before it is written (`config/saved-check.ts`). The reference graph (`domain/sources.ts`) has rows for keys, encoders, combos, forks, morse slots and macros. Two limits: Guard is wired in `ui/` (`ui/Workbench.tsx:234`), and `makeIo`'s default judge passes everything (`workbench/io.ts:227`), so a caller of `io` that is not the screen (a test, later WebMCP) gets no Guard unless it asks for one; and Paint, erase and the rule drafts dispatch from screens (`src/architecture/dispatching.baseline.json`, 13 entries), so they skip `io` and what it decides. Guard has no lighting rules today, so nothing is lost yet.

### 5. Layers that cannot lean the wrong way (ADR 0001, 0017) — kept above `sync/`, loose below

The tests enforce: nothing below `ui/` imports it; `operations/` imports only pure layers; screens never import a transport or a simulated board (`src/architecture/boundaries.test.ts`). Six screens still import the wire package (`boundaries.baseline.json`).

Below `sync/` the picture overstates: 8 files in `model/` import from `session/`, and the offline boards in `session/offline/` import `config/document.ts`. The layers there are a set, not a stack, and `ARCHITECTURE.md` should draw them so.

### 6. What a screen offers comes from capabilities (ADR 0002) — partly kept

Kept for lighting, pointing, double tap, the Behavior Library's kinds and Bluetooth (`capabilities/types.ts:10`). Not kept for the rest: `src/architecture/probing.baseline.json` lists 46 reads of 13 raw firmware fields (`is_split`, `max_combos`, `max_morses`, `macro_space_size` …) in 13 screens, the most in `ui/device/DeviceMode.tsx` and `ui/properties/DetailsSection.tsx`. `offer()` is not built (ADR 0002, "Progress"). ADR 0002 and 0003 still say "Proposed" although the code follows them.

## What a critical reviewer would raise

1. **State shape.** 48 top-level state fields and 61 action kinds (`model/workbench-state.ts:212`, `:313`). Two groups exist (`device`, `busy`; ADR 0032); what you want is the group that matters and is still spread out (idea 1). Risk: every new keyboard item is threaded by hand, and a missed `withWant` line is a silent draft bug.
2. **`ui/` is half the code.** 25,400 of 52,900 lines. Most is presentation, but pure logic still lives there: `ui/behaviors/library.ts` builds library rows beside `workbench/usage.ts`; Guard's wiring is in `ui/guard/`. Risk: logic that WebMCP or a Flow would need is reachable only through React.
3. **The simulated board is a second firmware.** `session/mock/board.ts` (1,486 lines) answers every test. There are no contract tests shared by the simulated and the real session (ADR 0002, "Still to do"), and no test runs against hardware. Risk: tests pass against behaviour RMK does not have; the browser smoke (`tests/e2e/smoke.spec.ts`) runs on the same simulation.
4. **The vendored WASM.** Two clients (`rynk-wasm`, `moergo-config-wasm`) are built by Nix from a flake with local patches (ADR 0033), never committed, and fetched from a CI branch by `scripts/setup-session.sh`. The supply chain is sound (keyed by the flake's hash) but single-sourced: a session or a contributor without that branch or Nix cannot run a test. They are 3.4 MB of the page, with jq another 0.8 MB.
5. **Live writes that bypass `sync/`.** Idea 2's list. It is the one place where "what you see is what the keyboard does" depends on nobody else writing.
6. **Guard is opt-in below the screen.** `makeIo` passes everything unless given a judge (idea 4). The first non-screen caller with real users (WebMCP) would write unguarded.
7. **Encoders and triggers in the graph.** Encoders are rows now (`domain/sources.ts`). Whether a combo's or a fork's trigger turns a layer on is undecided (ADR 0053 says a trigger is no use of a behavior; the graph still counts it as an activator for layers).
8. **Wording coverage.** The guard (`src/architecture/wording.ts`) stops a word the table holds from being written into a screen, but 13 of 23 screens are only partly in the table (`docs/wording.md`), so the two voices are uneven.
9. **Three files the size rule exempts.** `session/link-session.ts` 1,513, `session/mock/board.ts` 1,486, `ui/lighting/ConditionalRulesPanel.tsx` 1,056 (`src/architecture/file-size.test.ts`). The panel is the one people change.
10. **One 1 MB chunk.** The main bundle is 1,051 kB (319 kB gzip); Flows' scripts are split, jq and the screens are not.

## What is better than a reviewer would expect

- The architecture is tested, not described: boundaries, probing, dispatching, board facts, wording, modifiers, file size and the ADR index are each a test with a ratchet (`src/architecture/`).
- Every screen opens on every simulated board (`ui/every-screen.test.tsx`), and screens are clicked through the real reducer, `io` and Guard (`src/test/mount.tsx`, ADR 0030).
- A change is small: the last 30 commits touched a median of 7 files.

## Measurements (1 December 2026, `master` at `bacea5e`; 2 cores, Node 22)

| | |
|---|---|
| Lines (non-test) | `ui/` 25,402 (209 files); `model/` 8,850; `session/` 6,802; `workbench/` 3,751; `operations/` 2,927; `config/` 1,256; `sync/` 799; `domain/` 744; `layers/` 310; `capabilities/` 298; `firmware/` 225; total 52,953 |
| Biggest files | `session/link-session.ts` 1,513; `session/mock/board.ts` 1,486; `ui/lighting/ConditionalRulesPanel.tsx` 1,056; `session/mock/glove80.ts` 624; `ui/keymap/LayerPointing.tsx` 482 |
| Baselines | wire-package imports in `ui/` 6; screens dispatching edits 13; raw firmware field reads 46 in 13 screens |
| Direct session calls | `workbench/io-*.ts` 36 (reads and writes); `ui/` 20 files |
| Tests | 242 files, 2,353 tests; 102 s wall, 46 s in tests; the 24 `*.click.test.tsx` files take 25 s of it; slowest `ui/clipboard/magic-clipboard.click.test.tsx` 3.6 s |
| `tsc -b` / `oxlint` / `vite build` | 14 s / 0.3 s (2 warnings) / 1 s |
| CI | Checks on a pull request about 1.5 min; deploy about 2 min, with `tsc -b` and the tests before it |
| Bundle | main chunk 1,051 kB (319 kB gzip); WASM: `moergo_config_wasm` 1.9 MB, `rynk_wasm` 1.5 MB, jq 0.8 MB |
| A recent change | #85 (one answer for how a behavior is used): 30 files, across `domain/` 5, `workbench/` 4, `ui/` 10, `operations/` 3 |
| Commits | last 30 without merges: median 7 files, p75 17, max 45 |

To measure again: lines with `wc -l` over each folder without tests; tests with `npx vitest run --reporter=json`; CI with `gh run list`; the bundle with `npx vite build`.

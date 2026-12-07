# GLIDE4RMK working notes

A browser workbench for RMK/Rynk keyboards (Glove80, Go60 and plain RMK boards): edit the keymap, lighting and device settings live or in a file. The look and organization follow GLIDE: its colours, key drawing, top bar, side panel and key editor.

## Rules
- Leave every file you touch at least as clean as you found it.
- Every change keeps the guards green. Do not add to a baseline or an allow-list to make a test pass; fix the code.
- A decision that shapes the code goes in an ADR (`docs/adr/`, next number, one page, with a `**Status:**` line); `npm run docs` lists it in the README's table, which is never edited by hand.

## Layers (src/architecture/boundaries.ts; the map: docs/ARCHITECTURE.md)
- `session/` talks to keyboards (transports, the simulated boards); `config/` reads and writes layout files; `model/` holds plain data and pure functions; `domain/` the reference graph; `capabilities/` what a keyboard can do; `sync/` the write path (read, plan the difference, write, read back; ADR 0012, 0021); `operations/` named changes, image in, image out (ADR 0019); `workbench/` the open workbench without a screen: state, reducer, `io`, the draft (ADR 0017); `ui/` the screens.
- Core layers and `workbench/` never import `ui/`; nothing below `workbench/` imports it. Screens never import a transport or the simulated boards; they use the session interface.
- Screens never import the generated wire package (`src/vendor/rynk-wasm`): action types come from `model/action-types.ts`, geometry from `model/keyboard.ts`. Device types come from `session/types.ts`, lighting types from `model/lighting-types.ts`; the guard fails on any import.
- What a screen offers is asked of capabilities (`ui/use-capabilities.ts`), never by probing firmware or testing a nullable field (`src/architecture/probing.ts`).
- Screens change the layout through `io`; they dispatch only their own state (selection, mode, hover), never an edit (`src/architecture/dispatching.ts`). Draft edits that are not operations are `io` methods too (`workbench/io-drafts.ts`).

## Where things go
- A rule about keys, layers, bindings or lighting: a pure function in `model/` with its own test (see `model/key-slots.ts`, `model/lighting/`). Logic that needs the workbench, the reference graph or the write path: `workbench/`. Screens only show it and call `io` (ADR 0017).
- Which screens and sections exist: `ui/areas.ts`. Keyboard-wide settings (name, keyboard, firmware options, lighting output): Layout properties, `ui/properties/` (ADR 0015). The app's words, in both voices: `ui/terms.ts`.
- When changes reach the keyboard: Draft or Live (ADR 0010, 0022; `workbench/draft/`; the hooks and Live's own send in `ui/draft/`). Something new the keyboard stores joins `KeyboardImage` (`sync/image.ts`) with a planner and a writer entry, and its read; what you want is `state.want`, the same image (ADR 0018, 0058), set through `withWant` (`workbench/draft/base.ts`) and read by screens directly or through `model/wanted.ts`; never a separate Apply, never a state field of its own.
- How anything reaches the keyboard: the write path, `sync/` (ADR 0012, `docs/specs/sync.md`): read fresh, `planSync` only the difference (keys by whole row), `syncTo` writes and reads back. A bulk change is an operation (`operations/`, `io.apply`) or another image committed with `commitImage` (`workbench/apply.ts`), as imports are; in Live it goes through Send's path. Never write a whole table or keymap "to be sure", never send an unchanged item. A single Live edit is a commit too (`commitValues`); `src/architecture/live-writes.ts` fails on a `session.…set…(` call in `workbench/io-*.ts` (try-out lights excepted).
- What protects a layout: GLIDE4RMK Guard (ADR 0011). Rules in `domain/guard.ts` (stop or ask, only what a change breaks); every key and slot write passes `io` (`ui/guard/guardIo.ts`), and a commit (operation, import) is judged once, whole (`guardJudge`); several keys that form one change go through `io.writeKeys`. Guard speaks with its label: `askConfirm({ guard: true })`, `showToast(…, { guard: true })`.
- Lists with row actions: `ui/RowMenu.tsx` (right-click, long press, ⋮). Resizable panes: `ui/panes.tsx`.
- Anything kept in the browser: `ui/settings.ts` (`SETTING_KEYS`, `createSetting`). Never use `localStorage` directly; never rename a key.
- The canvas: `ui/KeyboardCanvas.tsx` with its parts in `ui/canvas/` (decor, geometry, BoardWell, keys, devices).
- Selecting keys: `model/key-selection.ts` (pure), gestures in `ui/keymap/useKeySelection.ts`; one-key tools act on the last selected. Paint, Select and the lit view: `ui/keymap/lightView.ts`. Try out: `workbench/io-try-out.ts`, `model/lighting/try-out.ts`, `ui/keymap/useTryOut.ts`; never in the draft or the history. Status lights and battery bars are set on the key (ADR 0035); MoErgo's status setups are Flows. A module store that ends with the workbench (like these, the open windows, the kept draft) is made with `createWorkbenchStore` (`ui/workbench-store.ts`, ADR 0024): `endWorkbench` resets every one, and so does the test setup after each test; never hand-roll `listeners = new Set` for one, nor reset it in a test.
- A board's own facts (geometry, labels, LEDs, key groups, add-ons, Magic layer, what its RMK build keeps): its profile in `model/boards/` (Glove80 geometry is generated from GLIDE's board file); what a connected keyboard can do: capabilities (`bleProfilesOf` for its Bluetooth profiles). Nothing else names a board, keeps a table for one or branches on one; Flows read `$view.board` (ADR 0037, `src/architecture/board-facts.ts`).

## Style
`docs/STYLE-GUIDE.md` has every rule, each with the test that enforces it: theme tokens only, the named type sizes, modifiers through `keyface/`, the app's words from `useTerms` in both voices, messages that lead with the consequence, `askConfirm`/`showToast`, Guard's voice. Browser-local preferences: `ui/preferences.ts`, kept with `ui/settings.ts`. Files at most 500 lines (`src/architecture/file-size.test.ts`); split by job, not by size.

## Tests
- A `WorkbenchState` for a test: `testState({ bundle, state })` from `src/test/state.ts`, never an object literal cast to `WorkbenchState`; a new state field is then one edit there.
- What a screen shows: render it in a test workbench, `renderInWorkbench(<Screen />, { bundle, state })` or `testWorkbench(…)` from `src/test/workbench.tsx`. Overrides are typed; do not cast a whole context. For a realistic board use a real bundle (`openBundle`, `workbench/open.ts`, on the offline Glove80).
- What a screen does when clicked, dragged or typed into, or what its effects do: `mountWorkbench(<Screen />, { board | fixture, mode })` from `src/test/mount.tsx` (ADR 0030), in a file named `*.click.test.tsx` that starts with `// @vitest-environment happy-dom`. It mounts on the harness below with the real reducer, `io` and Guard, and gives `click`, `key`, `drag`, `button`, `canvasKey`, `until`; check what reached the board through `bench.session`. Do not convert a static test just to convert it.
- Core tests that need a workbench open one with `withTestWorkbench(board | { fixture }, { mode }, check)` (`src/test/harness.ts`, ADR 0029); never wire `makeIo` and the reducer by hand. A plain Glove80 is `{ fixture: "plain" }`; TailorKey (`"tailorkey"`) is for round-trips and Flows. A small `KeyboardImage` for unit and operation tests: `layout()` in `src/test/image.ts`.
- Pure logic gets a plain test next to it.

## Checking work
- A session starts with `scripts/setup-session.sh`: the WASM clients CI built (branch `ci/vendor-wasm-out`) into `src/vendor`, never committed, and `npm ci` when needed; it warns when they were built from another flake. With Nix, `npm run wasm` builds them; it and the pre-scripts of `npm test`/`build`/`dev` skip Nix when `src/vendor/WASM_KEY` matches the flake.
- Then `npx tsc -b`, `npx oxlint` and the tests. `npm run t -- <paths>` prints only failures and totals; run the tests for what you changed, the whole suite before a large merge. `just check` runs lint, tests and the production build.
- The browser smoke test (`tests/e2e/smoke.spec.ts`, Playwright, Chromium only): `npm run e2e` installs Playwright's Chromium (only this script does, never the setup), builds with the simulated boards and checks that each opens, a key changes, Send writes it and the page logs no error. `E2E_CHROMIUM=/path/to/chrome npm run e2e` uses a browser already installed (where Playwright's download is blocked); `npm run e2e -- --headed` to watch. Checks runs it on every pull request.
- Search only in `src/` and `docs/`; `.rgignore` hides golden files and fixtures (open one by path when needed).
- When a change touches a module that writes to the keyboard, move its writes onto the one path in the same change (ADR 0013); never add a write that bypasses Guard and the draft.

## Docs
Start at `docs/START-HERE.md`; it says which page to read when. Per change: a decision gets an ADR (`docs/adr/`, then `npm run docs`); a module or screen you change gets its page in `docs/specs/` updated in the same PR; a `docs/todo.md` item is struck in the PR that does it, with the PR's number; a GLIDE port updates its row in `docs/glide-parity.md` (`scripts/glide-since.sh <feature>`). No line counts outside `docs/architecture-evaluation.md`'s dated section, and no log of what shipped.

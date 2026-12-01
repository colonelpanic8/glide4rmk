# GLIDE4RMK working notes

A browser workbench for RMK/Rynk keyboards (Glove80, Go60 and plain RMK boards): edit the keymap, lighting and device settings live or in a file. The look and organization follow GLIDE: its colours, key drawing, top bar, side panel and key editor.

## Rules
- Leave every file you touch at least as clean as you found it.
- Every change keeps the guards green. Do not add to a baseline or an allow-list to make a test pass; fix the code.
- A decision that shapes the code goes in an ADR (`docs/adr/`, next number, one page, with a `**Status:**` line); `npm run docs` lists it in the README's table, which is never edited by hand.

## Layers (src/architecture/boundaries.ts; the map: docs/ARCHITECTURE.md)
- `session/` talks to keyboards (transports, the simulated boards); `config/` reads and writes layout files; `model/` holds plain data and pure functions; `domain/` the reference graph; `capabilities/` what a keyboard can do; `sync/` the write path (read, plan the difference, write, read back; ADR 0012, 0021); `operations/` named changes, image in, image out (ADR 0019); `workbench/` the open workbench without a screen: state, reducer, `io`, the draft (ADR 0017); `ui/` the screens.
- Core layers and `workbench/` never import `ui/`; nothing below `workbench/` imports it. Screens never import a transport or the simulated boards; they use the session interface.
- Screens never import the generated wire package (`src/vendor/rynk-wasm`): action types come from `model/action-types.ts`, geometry from `model/keyboard.ts`. Older files on the baseline (`boundaries.baseline.json`) leave it when touched; the guard fails on a new one.
- What a screen offers is asked of capabilities (`ui/use-capabilities.ts`), never by probing firmware or testing a nullable field (`src/architecture/probing.ts`).
- Screens change the layout through `io`; they dispatch only their own state (selection, mode, hover), never an edit (`src/architecture/dispatching.ts`). Older ones are on its baseline and leave it when touched.

## Where things go
- A rule about keys, layers, bindings or lighting: a pure function in `model/` with its own test (see `model/key-slots.ts`, `model/lighting/`). Logic that needs the workbench, the reference graph or the write path: `workbench/`. Screens only show it and call `io` (ADR 0017).
- Which screens and sections exist: `ui/areas.ts`. Keyboard-wide settings (name, keyboard, firmware options, lighting output): Layout properties, `ui/properties/` (ADR 0015). The app's words, in both voices: `ui/terms.ts`.
- When changes reach the keyboard: Draft or Live (ADR 0010, 0022; `workbench/draft/`; the hooks and Live's own send in `ui/draft/`). Something new the keyboard stores joins `KeyboardImage` (`sync/image.ts`) with a planner and a writer entry, and what you want reads it through `wantOf`/`withWant` (`workbench/draft/want.ts`, ADR 0018); never a separate Apply.
- How anything reaches the keyboard: the write path, `sync/` (ADR 0012, `docs/sync.md`): read fresh, `planSync` only the difference (keys by whole row), `syncTo` writes and reads back. A bulk change is an operation (`operations/`, `io.apply`) or another image committed with `commitImage` (`workbench/apply.ts`), as imports are; in Live it goes through Send's path. Never write a whole table or keymap "to be sure", never send an unchanged item. Single-value Live writes in `workbench/io-*.ts` and the condition rules panel's whole-table rule write still bypass it (`docs/ARCHITECTURE.md`); do not add more.
- What protects a layout: GLIDE4RMK Guard (ADR 0011). Rules in `domain/guard.ts` (stop or ask, only what a change breaks); every key and slot write passes `io` (`ui/guard/guardIo.ts`), and a commit (operation, import) is judged once, whole (`guardJudge`); several keys that form one change go through `io.writeKeys`. Guard speaks with its label: `askConfirm({ guard: true })`, `showToast(…, { guard: true })`.
- A question before something that cannot be undone: `askConfirm`; a note that something happened: `showToast` (`ui/messages/store.ts`). Never `window.confirm`/`alert`.
- A greyed-out button says why: `<Button disabled reason="…">`.
- Lists with row actions: `ui/RowMenu.tsx` (right-click, long press, ⋮). Resizable panes: `ui/panes.tsx`.
- Anything kept in the browser: `ui/settings.ts` (`SETTING_KEYS`, `createSetting`). Never use `localStorage` directly; never rename a key.
- The canvas: `ui/KeyboardCanvas.tsx` with its parts in `ui/canvas/` (decor, geometry, BoardWell, keys, devices).
- Selecting keys: `model/key-selection.ts` (pure), gestures in `ui/keymap/useKeySelection.ts`; one-key tools act on the last selected. Paint, Select and the lit view: `ui/keymap/lightView.ts`. Try out: `workbench/io-try-out.ts`, `model/lighting/try-out.ts`, `ui/keymap/useTryOut.ts`; never in the draft or the history. Status lights and battery bars are set on the key (ADR 0035); MoErgo's status setups are Flows. A module store that ends with the workbench (like these, the open windows, the kept draft) is made with `createWorkbenchStore` (`ui/workbench-store.ts`, ADR 0024): `endWorkbench` resets every one, and so does the test setup after each test; never hand-roll `listeners = new Set` for one, nor reset it in a test.
- A board's own facts (geometry, labels, LEDs, key groups, add-ons, Magic layer, what its RMK build keeps): its profile in `model/boards/` (Glove80 geometry is generated from GLIDE's board file); what a connected keyboard can do: capabilities (`bleProfilesOf` for its Bluetooth profiles). Nothing else names a board, keeps a table for one or branches on one; Flows read `$view.board` (ADR 0037, `src/architecture/board-facts.ts`).

## Style (tests enforce these)
- Colours only from theme tokens (Tailwind `text-ink`, `bg-panel`, `border-line`, `var(--color-…)`), never a literal or Tailwind's palette (`ui/theme/colours.test.ts`). The six themes are data in `ui/theme/themes.ts` (ADR 0014); a new token is named in `src/index.css` `@theme` and given a value in `themeTokens`; every theme stays legible (`themes.test.ts`).
- Browser-local preferences (computer, special keys, panel sides …): `ui/preferences.ts`; Settings: `ui/SettingsPanel.tsx`. Key pictures and per-computer modifiers: `ui/keyface/` (`keyFace`), never in a screen.
- Modifiers read as the computer chosen in Settings writes them, everywhere: key faces, slots, lists, messages. Text goes through `useKeyText`/`useTextContext` (labels take a `TextContext`) and `ui/keyface/modifiers.ts`; never write ⌘ ⌥ ⌃ ⇧ in code (`src/architecture/modifier-text.test.ts`). The app's own shortcuts (`appShortcut`) follow the computer the page runs on.
- Text only in the named sizes: `text-caption` 10, `small` 11, `body` 12, `ui` 13, `title` 15, `heading` 20, `display` 30 (`ui/theme/typography.test.ts`). Fonts: Inter, JetBrains Mono (`src/assets/fonts`).
- Files at most 500 lines (`src/architecture/file-size.test.ts`); a few older ones are listed and may only shrink. Split by job, not by size.
- Less text: a control that explains itself needs no hint. Messages lead with the consequence.
- The app's own words come from `useTerms` (`ui/terms.ts`), never written into a screen (`src/architecture/wording.ts`). A screen you touch moves its words in and is checked in both voices (`VOICES`, `speak` from `src/test/voices.ts`); `docs/wording.md` lists what is left.

## Tests
- What a screen shows: render it in a test workbench, `renderInWorkbench(<Screen />, { bundle, state })` or `testWorkbench(…)` from `src/test/workbench.tsx`. Overrides are typed; do not cast a whole context. For a realistic board use a real bundle (`openBundle`, `workbench/open.ts`, on the offline Glove80).
- What a screen does when clicked, dragged or typed into, or what its effects do: `mountWorkbench(<Screen />, { board | fixture, mode })` from `src/test/mount.tsx` (ADR 0030), in a file named `*.click.test.tsx` that starts with `// @vitest-environment happy-dom`. It mounts on the harness below with the real reducer, `io` and Guard, and gives `click`, `key`, `drag`, `button`, `canvasKey`, `until`; check what reached the board through `bench.session`. Do not convert a static test just to convert it.
- Core tests that need a workbench open one with `withTestWorkbench(board | { fixture }, { mode }, check)` (`src/test/harness.ts`, ADR 0029); never wire `makeIo` and the reducer by hand. A plain Glove80 is `{ fixture: "plain" }`; TailorKey (`"tailorkey"`) is for round-trips and Flows. A small `KeyboardImage` for unit and operation tests: `layout()` in `src/test/image.ts`.
- Pure logic gets a plain test next to it.

## Checking work
- A session starts with `scripts/setup-session.sh`: the WASM clients CI built (branch `ci/vendor-wasm-out`) into `src/vendor`, never committed, and `npm ci` when needed; it warns when they were built from another flake. With Nix, `npm run wasm` builds them; it and the pre-scripts of `npm test`/`build`/`dev` skip Nix when `src/vendor/WASM_KEY` matches the flake.
- Then `npx tsc -b`, `npx oxlint` and the tests. `npm run t -- <paths>` prints only failures and totals; run the tests for what you changed, the whole suite before a large merge. `just check` runs lint, tests and the production build.
- The browser smoke test (`tests/e2e/smoke.spec.ts`, Playwright, Chromium only): `npm run e2e` installs Playwright's Chromium (only this script does, never the setup), builds with the simulated boards and checks that each opens, a key changes, Send writes it and the page logs no error. `E2E_CHROMIUM=/path/to/chrome npm run e2e` uses a browser already installed (where Playwright's download is blocked); `npm run e2e -- --headed` to watch. Checks runs it on every pull request.
- Search only in `src/` and `docs/`; `.rgignore` hides golden files and fixtures (open one by path when needed). Big files (`session/link-session.ts`, `session/mock/board.ts`): find the line first, then read only that range.
- When a change touches a module that writes to the keyboard, move its writes onto the one path in the same change (ADR 0013); never add a write that bypasses Guard and the draft.

## Docs
- `docs/ARCHITECTURE.md` — the layers and how a change flows (no line counts: they drift). `docs/todo.md` — the one list of what is left, best value first: strike an item in the PR that does it, with the PR's number; no log of what shipped.
- `docs/glide-parity.md` — what came from GLIDE (`moosylog/glide-src`), feature by feature, with the GLIDE commit last ported; `scripts/glide-since.sh <feature>` prints what GLIDE changed since. Update the row when you port; what is left is its last table and `docs/todo.md`.
- `docs/ux-brief.md` — the UX brief (areas, flows, principles). `docs/wording.md` — each screen and the two voices. `docs/adr/` — decisions, newest last; on a conflict in its README's table, take either side and run `npm run docs`. `docs/glossary.md` — words. `docs/sync.md` — how writing to the keyboard works.

# Start here

GLIDE4RMK edits RMK keyboards (Glove80, Go60, plain RMK boards) in the browser, live over USB or Bluetooth or in a layout file. This page is the short tour for an engineer; the details are in the pages it links. People who use the app read the [README](../README.md).

## Run it

```bash
scripts/setup-session.sh     # the WASM clients CI built, and npm ci when the lock file changed
npm run dev                  # Vite; VITE_ENABLE_MOCKS=1 adds the simulated boards
npm run t -- <paths>         # tests: failures and totals only (npx vitest run for all of it)
npm run t:related -- <files> # only the tests that import the files you changed
npx tsc -b && npx oxlint     # types and lint, before every push
npm run e2e                  # the browser smoke test (Playwright, Chromium)
```

With Nix, `nix develop` then `just` lists everything: `just dev-mocks`, `just check` (lint, tests, build), the Tauri desktop app (`just tauri-run`) and the Android app (`just android-dev`). `npm run wasm` builds the two WASM clients from the flake; without Nix, the setup script copies the ones CI built from the `ci/vendor-wasm-out` branch and warns when they came from another flake (ADR 0033).

**Builds and apps.** `nix build` gives the deployable site; `nix build .#rynkbench-tauri` the desktop app (hidapi and bluest behind the same session commands; on Linux the usual udev rules for raw HID). The Android app (`just android-apk`) reaches a bonded keyboard over BLE through a Kotlin plugin; its generated Gradle project under `src-tauri/gen/android/` is committed, so never re-run `cargo tauri android init`. To move the firmware pin: `XDG_CACHE_HOME="$(mktemp -d)" nix flake update rmk moergo-rmk`, then `just check` and `just nix-check`. Simulated boards are left out of builds unless `VITE_ENABLE_MOCKS=1`.

## Where things live

| Folder | What is in it |
|---|---|
| `src/ui/` | The screens (React). They read the workbench and call `io`; they never write to a keyboard |
| `src/workbench/` | The open workbench without a screen: state, reducer, `io`, the draft, opening a keyboard |
| `src/operations/` | Named changes, image in, image out; the catalog Flows call; `flows/`, the `.flows` runner |
| `src/sync/` | The write path: read, plan the difference, write, read back |
| `src/domain/` | The reference graph (who refers to what) and Guard's rules |
| `src/model/` | Plain data and pure functions: keys, slots, macros, lighting, board profiles (`model/boards/`) |
| `src/config/` | Layout files in and out (TOML, MoErgo JSON) |
| `src/capabilities/` | What a connected keyboard can do, from its firmware's answers |
| `src/session/` | The one interface to a keyboard; transports, the simulated boards (`mock/`) and files (`offline/`) behind it |
| `src/architecture/` | The tests that keep the architecture: layers, probing, dispatching, board facts, wording, file size, the ADR index |
| `src/test/` | Test harnesses: `state.ts` (a state), `harness.ts` (core), `workbench.tsx` (render), `mount.tsx` (click) |
| `flows/` | Flows: `.flows` files, one folder per board and `shared/` ([how to write one](../flows/README.md)) |
| `src-tauri/` | The desktop and Android apps, with native HID and BLE transports |
| `nix/`, `flake.nix` | How the WASM clients and the site are built; patches to the MoErgo converter |

## Which page to read

| Read | When |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | First, after this page: the one diagram, how a change flows, every layer by job, the tests that keep it, known limits |
| [adr/](adr/README.md) | Before changing something fundamental: why it is built this way, and what was turned down |
| [specs/](specs/README.md) | Before changing a module: what it promises, its files and tests |
| [specs/ui/](specs/ui/README.md) | Before changing a screen: its drawing, parts, states, messages and tests |
| [STYLE-GUIDE.md](STYLE-GUIDE.md) | Before adding anything people see: colours, type, words, modifiers, Guard's voice |
| [todo.md](todo.md) | To pick work: the one list of what is left |
| [architecture-evaluation.md](architecture-evaluation.md) | To see where the architecture leaks, with the evidence |
| [glide-parity.md](glide-parity.md) | Before porting from GLIDE: what came from it, from which commit |
| [glossary.md](glossary.md), [wording.md](wording.md) | For a word, and for where each screen stands with the two voices |
| [ux-brief.md](ux-brief.md), [more-rmk-keyboards.md](more-rmk-keyboards.md) | The UX brief; what more RMK boards would take |
| [../AGENTS.md](../AGENTS.md), [../CLAUDE.md](../CLAUDE.md) | Always, if you are an AI assistant: the working rules in full |

## The five rules that matter

1. **A screen never writes.** It calls `io` (`useWorkbench()`); `io` asks Guard, commits to what you want and lets the mode decide when the keyboard gets it. Screens dispatch only their own state (`src/architecture/dispatching.ts`).
2. **One way to the keyboard.** Every write reads fresh, writes only the difference and reads it back (`src/sync/`, [specs/sync.md](specs/sync.md)). Never write a whole table "to be sure"; never add a write that skips the path.
3. **A change is a pure function.** A bulk change is an operation in `src/operations/`, image in, image out, with a plain test. Guard judges its result once; it is one Undo step.
4. **One place per fact.** A board's facts are its profile in `src/model/boards/`; what a keyboard can do is a capability. Nothing else names a board or reads a raw firmware field (`src/architecture/board-facts.ts`, `probing.ts`).
5. **Only the design system.** Theme tokens, the named type sizes, words from `ui/terms.ts`, modifiers as the person's computer writes them; tests fail otherwise ([STYLE-GUIDE.md](STYLE-GUIDE.md)).

## Adding something

- **A keyboard:** a profile in `src/model/boards/profiles/` with its geometry, LEDs, key groups and add-ons; registered in `src/model/boards/profiles.ts` (ADR 0037). What its firmware offers needs nothing: capabilities read it.
- **An operation:** a pure `run(image, input, facts)` in `src/operations/`, its inputs described as data, listed in `operations/catalog.ts`, with a test in `operations/`. Screens call it with `io.apply(name, input)` (ADR 0019).
- **A capability:** an id in `src/capabilities/types.ts`, resolved in `capabilities/resolve.ts` from the connect-time facts, tested in `capabilities/capabilities.test.ts`; screens ask `useCapability(id)` (ADR 0002).
- **Something new the keyboard stores:** a field of `KeyboardImage` (`src/sync/image.ts`), its read (`sync/read.ts`, and `imageOfBundle` in `workbench/initial-state.ts` for the connect snapshot), a planner and a writer entry (`sync/plan.ts`, `sync/write.ts`). What you want holds it at once: `state.want` is a `KeyboardImage` (ADR 0058).
- **A screen or a section:** listed in `src/ui/areas.ts`; words in `src/ui/terms.ts` in both voices; a render test with `renderInWorkbench` and, if it is clicked, a `*.click.test.tsx` with `mountWorkbench` (ADR 0030); a page in [specs/ui/](specs/ui/README.md).
- **A Flow:** a `.flows` file in `flows/shared/` or a board's folder ([flows/README.md](../flows/README.md), ADR 0025, 0027), with a test in `src/workbench/flows*.test.ts`.
- **A decision:** an ADR with the next number ([adr/](adr/README.md)), then `npm run docs`.

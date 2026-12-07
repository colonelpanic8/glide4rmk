# Architecture

How GLIDE4RMK is built, in one page: the picture, why it holds, how a change travels from a click to the keyboard and back, each layer by its job, the tests that keep it so, and where it does not hold yet. Decisions are in [adr/](adr/README.md), modules in [specs/](specs/README.md); this page links them and does not repeat them.

## At a glance

```
 a click ──▶ ui/  screens: show the state, call io; never write
              │  io.* (useWorkbench)
              ▼
         workbench/  state + reducer + io + the draft ◀── Guard judges first (domain/guard.ts)
              │            │
              │            └─ operations/  named changes, image in, image out (Flows call these)
              │ Send, or at once in Live
              ▼
         sync/  read fresh ─▶ plan the difference ─▶ write it ─▶ read back
              │
         session/  one interface ─▶ WebHID · Web Serial · Web Bluetooth · Tauri · simulated · file
              │
           keyboard ──▶ topic events (layer, battery, lights) ──▶ reducer ──▶ screens

 below, used by all: model/ (plain data, pure rules) · domain/ (reference graph) ·
                     capabilities/ (what this keyboard can do) · config/ (layout files)
```

The workbench holds two pictures of the keyboard as `KeyboardImage`s (`sync/image.ts`): `base`, what it held at the last read, and what you want. Every edit changes what you want. The draft is their difference; Send writes only that and reads it back into `base`.

## Why it holds

Each idea removes a class of bugs instead of fixing them one at a time. Where an idea is only partly true in the code, [architecture-evaluation.md](architecture-evaluation.md) shows where, and [todo.md](todo.md) has the item.

1. **Two pictures; a change is their difference** (ADR 0018, 0022). Review & send, Send, Discard, the kept draft and Undo all read the same two images, so there is no second bookkeeping to drift. *Partly:* what you want is assembled from state fields by `wantOf`/`withWant` (`workbench/draft/want.ts`), not stored (todo 15).
2. **One way to the keyboard** (ADR 0012, 0021; [specs/sync.md](specs/sync.md)). Read fresh, check nobody changed the same thing, write only what differs, read back.
3. **A change is a named, pure function** (ADR 0019, 0020, 0031). Image in, image out, typed inputs as data, tested in milliseconds. Flows call exactly what a click calls (ADR 0025).
4. **A guard that understands the layout** (ADR 0011, 0036, 0044). Guard reads the reference graph and judges a change whole, before it is made; it stops what breaks a reference, asks before cutting a layer off, and reads every saved file back. It is on by default in `io` (`workbench/guard.ts`), so a caller other than the screen is judged too; with nobody to ask, a question is a no.
5. **Layers that cannot lean the wrong way** (ADR 0001, 0017). The rules are tests; a screen that reaches for a transport, or a core module that reaches for React, fails the build.
6. **Capabilities, not versions or board names** (ADR 0002, 0037, 0054). A screen asks what this keyboard can do (`useCapability`), and what it offers when that needs more than one capability, a board fact or a connection (`useOffer`); a board's facts live in its profile.

What it buys: Undo covers every edit in Draft and Live, and in Live puts the keyboard back; a send that fails part-way leaves the rest in the draft; a new bulk change is one operation and its test, and staging, Guard, Send, Undo and Live atomicity come with it.

## How a change flows

1. **Click.** A screen calls `io` from `useWorkbench()` (`ui/state.tsx`). It never calls the session for the layout, and dispatches only its own state (selection, mode, hover).
2. **Guard.** A key or slot write passes `ui/guard/guardIo.ts`; a commit (operation, import, paste) is judged once, whole, by Guard in `io` itself (`workbench/guard.ts`); the screen's `guardJudge` gives it words and questions. Stop: nothing changes. Ask: only after a yes.
3. **Commit.** `commitImage` dispatches one `commit`: what you want changes, and the history gains one step of patches (`workbench/draft/history.ts`). The reducer (`workbench/reducer.ts`) is the only place state changes.
4. **Draft.** In Draft the change waits; the connection chip counts it and Review & send lists it by area and layer (`workbench/draft/changes.ts`). In Live a commit goes at once through Send's path; Paint, rules and pointing go 0.6 s after the last change (`ui/draft/DraftKeeper.tsx`).
5. **Sync.** Send (`workbench/draft/send.ts`) reads the keyboard (`sync/read.ts`), runs the three-way check (`sync/conflicts.ts`) and asks before overwriting a change made on the keyboard, plans only the difference with keys by whole rows (`sync/plan.ts`), and writes it (`sync/write.ts`).
6. **Read-back.** What was written is read again into `base`, so what reached the keyboard leaves the draft and what did not stays.

The full description, with what goes through this path and what does not yet: [specs/sync.md](specs/sync.md).

## The layers, by job

| Layer | Its job | Imports (tested) |
|---|---|---|
| `ui/` | Screens, React context and hooks, words (`terms.ts`), themes, key faces, the canvas, Guard's questions (`guard/`), module stores that end with the workbench (`workbench-store.ts`) | anything below; never a transport, a simulated board or the wire package |
| `workbench/` | The open workbench without a screen: opening a keyboard (`open.ts`), state (`initial-state.ts`), `reducer.ts`, `io.ts` and its parts (`io-keys`, `io-layers`, `io-lighting`, `io-settings`, `io-import`, `io-try-out`, `io-drafts`, `io-device`), committing (`apply.ts`), the draft (`draft/`), the usage report (`usage.ts`), key details (`key-report.ts`) | every core layer; never `ui/` |
| `operations/` | Named changes, the catalog (`catalog.ts`), the description Flows read (`describe.ts`), the `.flows` runner (`flows/`) | `model/`, `domain/`, `layers/`, the pure parts of `sync/`; never a session, `config/`, `workbench/` or `ui/` |
| `sync/` | The write path: `image`, `items`, `patch`, `plan`, `read`, `write`, `conflicts` | `model/`, the session interface |
| `domain/` | The reference graph (`sources.ts`, the edge table; `graph.ts`; `queries.ts`) and Guard's rules (`guard.ts`) | `model/`; the wire package only in `sources.ts` |
| `layers/` | Layer move and delete rewrites | below `operations/` |
| `config/` | Layout files in and out: TOML, MoErgo JSON, the import (`transfer.ts`, `import-layout.ts`), the saved-file check | below `operations/` |
| `model/` | Plain data and pure rules: key slots, selection, combos, macros, morse, history, lighting, board profiles (`boards/`), the state's types | below `operations/` |
| `capabilities/` | Capability ids and their resolution from the connect-time facts | nothing outside itself |
| `session/` | The interface (`types.ts`), the protocol core (`link-session.ts`, with its watchdog, keymap and lighting parts in `link-*.ts`), transports, simulated boards (`mock/`), files (`offline/`) | below `operations/` |
| `vendor/` | The generated WASM clients (`rynk-wasm`, `moergo-config-wasm`), never committed | — |

Below `sync/` the layers are a set, not a stack: `model/` uses types from `session/`, and the offline boards in `session/` parse files with `config/`. Where a new piece of code goes is one question: what does it need? Only data: `model/`. The workbench, the graph or the write path: `workbench/`. React, words or the person's attention: `ui/` (ADR 0017).

## The tests that keep the architecture

| Test | Keeps |
|---|---|
| `src/architecture/boundaries.test.ts` | The import rules above; `boundaries.baseline.json` (empty: no screen imports the wire package) |
| `src/architecture/dispatching.test.ts` | Screens dispatch no edits; `dispatching.baseline.json` |
| `src/architecture/probing.test.ts` | Screens read no raw firmware field; `probing.baseline.json` |
| `src/architecture/live-writes.test.ts` | The io's parts write the keyboard only through the write path (try-out lights and device settings excepted, ADR 0056); no baseline |
| `src/architecture/board-facts.test.ts` | Only board profiles name a board (ADR 0037) |
| `src/architecture/wording.test.ts` | No screen writes a word `ui/terms.ts` holds (ADR 0040) |
| `src/architecture/modifier-text.test.ts` | No modifier symbol written in code |
| `src/architecture/test-states.test.ts` | Every test builds its `WorkbenchState` with `testState` (`src/test/state.ts`) |
| `src/architecture/file-size.test.ts` | Files at most 500 lines; the listed older ones only shrink |
| `src/architecture/adr-index.test.ts` | The ADR table matches the records; no number used twice |
| `src/architecture/docs.test.ts` | Every file, link, ADR and todo item a doc names exists; every ADR's Status is an allowed form |
| `src/ui/every-screen.test.tsx` | Every area and section opens on every simulated board |
| `src/workbench/usage.golden.test.ts`, `src/layers/remap.golden.test.ts` | The graph's answers and the layer rewrites, against golden cases |
| `tests/e2e/smoke.spec.ts` | In Chromium: each simulated board opens, a key changes, Send writes it, no page error |

A baseline may only shrink: a fixed entry must be removed from it, and a new violation fails.

## Known limits

Each is a todo item; the evidence is in [architecture-evaluation.md](architecture-evaluation.md).

- What you want is assembled, not stored (todo 15).
- The Device screen calls the session itself (todo 12).
- The simulated board is the only keyboard the tests know (todo 22); a real keyboard is checked against the session contract by hand (`src/session/contract.ts`).
- Three files are over the size limit (todo 17, 18); the main chunk is over 1 MB (todo 21).

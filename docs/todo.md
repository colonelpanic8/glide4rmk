# Todo

The one list of what is left. Grouped by what it makes better; within a group, the best value for the effort first. Each item: why, where, done when, size (S a day or less, M a few days, L more than a week or several PRs). Why the architecture items matter: `docs/architecture-evaluation.md`. What GLIDE has that is not ported: the feature table, `docs/glide-parity.md`.

How to use it: take one item per PR and strike it there, with the PR's number (`~~…~~ #90`). Numbers are stable: an item keeps its number until it is removed, and a new item takes the next free number. Struck items are removed when the list is next rewritten. A decision goes in an ADR, not here. No log of what shipped: that is `git log`.

## Correctness

1. ~~**Condition rules' Apply as an operation.** Why: it writes the whole rule table at once, in both modes, without the fresh read or the three-way check. Where: `ui/lighting/ConditionalRulesPanel.tsx` (Apply), `workbench/io-lighting.ts` (`applyConditionalScenes`), a `set_rules` operation in `operations/`. Done when: Apply is a commit sent with everything else and `applyConditionalScenes` is gone. M.~~ #96
2. ~~**Live's single writes onto the write path.** Why: a change made on the keyboard elsewhere is overwritten. Where: `workbench/io-keys.ts` (key, encoder), `io-settings.ts` (combo, morse and fork slots, behavior timing), `io-layers.ts` (default layer), `io-lighting.ts` (lighting controls). Done when: each Live edit is a commit sent through Send's path, and a guard in `src/architecture/` fails on a new `session.*` write in `workbench/io-*.ts` (try-out lights excepted). M.~~ #97
3. ~~**Guard on by default.** Why: `makeIo` passes everything unless given a judge, so a caller other than the screen (WebMCP) writes unguarded. Where: `workbench/io.ts` (`passEverything`), `ui/guard/guardIo.ts` (`guardJudge` into `workbench/`). Done when: `makeIo` judges with Guard unless a test asks otherwise. S.~~ #88
4. ~~**Macros before the keys that run them.** Why: a macro region that shrinks and changes is written after the keys, so a key already rewritten can run the wrong macro for a moment. Where: `sync/plan.ts` (the `macros` item). Done when: a reworked region goes first, or the write is split; a test on the simulated board shows the order. S.~~ #124
5. **A prior-idle time of 0 survives a TOML file.** Why: it reads back as 120 ms. Where: the codec in `config/`; `workbench/io-import.test.ts` sets 120 to work around it. Done when: the workaround is gone and a round-trip test holds 0. S.
6. ~~**Blink duty above 100 in old files.** Why: a file saved before exports clamped may hold 128, which the firmware's reader refuses. Where: `config/document.ts` (import). Done when: import clamps to 100 with a note, or refuses with a reason; a test with 128. S.~~ #127
7. **Does a trigger turn a layer on?** Why: since ADR 0053 a combo's or a fork's trigger is no use of a behavior, but the graph still counts it as a layer activator for reachability and Guard. Where: `domain/sources.ts`, `domain/queries.ts`. Done when: decided in an ADR and the graph follows it. S.
8. **Discarding a layer change discards all of it.** Why: Review & send reverts the layers and their keys, encoders and lights, but not the combos, tap patterns and settings the change rewrote. Where: `workbench/draft/changes.ts`, `ui/draft/ReviewWindow.tsx`. Done when: a discard leaves no reference pointing at a moved layer; a click test. M.
9. **The Go60's fourth Bluetooth key from MoErgo JSON.** Why: an import puts `USER(3)` (next profile) where MoErgo had profile 4. Where: `nix/patches/moergo-rmk-go60-moergo-json.patch`. Done when: a fourth profile maps to nothing with a note, or to its RMK meaning. S.

## Architecture

10. ~~**Wire types out of screens.** Why: six screens still import the generated package. Where: `src/architecture/boundaries.baseline.json`. Done when: the baseline is empty. S.~~ #94
11. ~~**Library rows out of `ui/`.** Why: `ui/behaviors/library.ts` builds rows from the usage report beside `workbench/usage.ts`, so a Flow or WebMCP cannot reach them. Where: those two files. Done when: the rows are built in `workbench/` and `ui/` only shows them. S.~~ #95
12. ~~**The Device screen's own writes, decided.** Why: Bluetooth pairing, automatic switching and split latency call the session from `ui/device/`; they are device settings, not the layout, but nothing says so. Where: `ui/device/BleCard.tsx`, `SplitLatencyCard.tsx`, `AutoSwitchToggle.tsx`. Done when: an ADR says which writes may skip the draft, and those calls go through `io`. S.~~ #101
13. ~~**Screens stop dispatching edits.** Why: Paint, erase, the rule drafts and the pointing draft skip `io` and what it decides. Where: `src/architecture/dispatching.baseline.json` (13 entries: `ui/keymap/useKeyLights.ts`, `LayerPointing.tsx`, `ConditionalRulesPanel.tsx`, `ui/draft/`). Done when: the baseline is empty. M.~~ #93
14. ~~**Capabilities and `offer()` for everything a screen offers.** Why: 46 reads of raw firmware fields in 13 screens decide what is shown. Where: `src/architecture/probing.baseline.json`, `capabilities/`, ADR 0002. Done when: the baseline is empty and board presets are offers with their conditions. M.~~ #90, #92
15. ~~**Store what you want.** Why: what you want was assembled from about thirty state fields, so a new keyboard item touched eight places. Done when: the state holds `want` as a `KeyboardImage` and the separate fields and drafts are gone (ADR 0058). L.~~ #113, #114, #115
16. ~~**Contract tests for the session.** Why: the simulated board is a second firmware with nothing tying it to RMK. Where: `session/types.ts`, `session/mock/`, `session/link-session.ts`. Done when: one suite of contract tests runs on the simulated board and can run on a real keyboard (by hand, with a flag). M.~~ #98
17. ~~**Split the condition rules panel by job.** Why: 1,056 lines, exempt from the size rule, and changed often. Where: `ui/lighting/ConditionalRulesPanel.tsx`. Done when: off the list in `src/architecture/file-size.test.ts`. M, with item 1.~~ #104
18. ~~**Split the protocol core and the simulated board by topic.** Why: 1,513 and 1,486 lines. Where: `session/link-session.ts`, `session/mock/board.ts`. Done when: both are off the size list. M each.~~ #105, #106

50. **The rest of the pure logic out of `ui/`.** Why: what a Flow or WebMCP would need should not be reachable only through React; Guard's io wrapper and the Live view's compositor moved in #117. Where: `ui/key-address.ts` (key places in words, also Guard's), `ui/keymap/layer-kinds.ts`, `ui/keymap/action-catalog.ts`, `ui/clipboard/clipBar.ts` (whether a paste fits), `ui/lighting/numberEntry.ts`, `ui/keymap/pickSearch.ts`; wording stays in `ui/` (`ui/labels.ts`, `ui/behaviors/library.ts`). Done when: each is in `model/` or `workbench/` with a plain test, or says in its header why it is the screen's. S.

## Tests and speed

19. ~~**Docs that stay true.** Why: no test fails when a doc names a file or an ADR that no longer exists. Where: `src/architecture/`. Done when: a test checks paths, ADR numbers and Status lines. S.~~ #91
20. ~~**Faster click tests.** Why: the click tests took more than half the suite's test time, two files mostly asleep. Done when: the suite's test time is down by a third on the same machine (ADR 0059). S.~~ #116
21. **Split the main chunk.** Why: 1,051 kB in one file. Where: `vite.config.ts`; the Flows window and jq, the effects gallery, the Device screen. Done when: the first chunk is under 600 kB. M.
22. **Try it in a browser and on a keyboard.** Why: several keys selected, picking keys, the effects gallery, exact timing, Try out, whole-row writes, imports and Live's own send have run only on the simulated boards. Where: a checklist in `tests/` or `docs/specs/`. Done when: each is tried on a Glove80 and the findings are items here. M.

## GLIDE parity

In the order to build them. GLIDE's files for each are in `docs/glide-parity.md` and GLIDE's `docs/specs/`.

23. **Crash screen.** Why: an error shows a blank page; GLIDE shows the error to copy and the layout to download. Where: GLIDE `dev/ui/crashScreen.jsx`; Save's export. Done when: a thrown render error shows it, with a test. S.
24. **"What do you want to do?"** Why: find a feature by saying what you want. Where: GLIDE `dev/ui/quickTips.js`, `dev/ui/tipSearch.js`; the Flows window. Done when: the search finds Flows and screens by intent. S.
25. **Layer, combo and behavior details.** Why: the same window keys have, for a layer row, a combo and a behavior row. Where: `workbench/key-report.ts`, `ui/keymap/KeyDetails.tsx`, `workbench/usage.ts`. Done when: each opens from its row's menu with Friendly, RMK and JSON views. S each.
26. **GLIDE's Flows as they are: a spike.** Why: each GLIDE Flow is rewritten by hand today. Where: `operations/flows/`, the MoErgo JSON round trip (`moergo-config-wasm`). Done when: GLIDE's `dev/flows/shared/` run through a MoErgo JSON round trip in a test, and the result says which survive. S.
27. **More GLIDE Flows.** Why: shift dance, symbol and number-row layers, mouse keys, app switcher, emoji, programmer punctuation, macOS ↔ Windows swap. Where: `flows/shared/`. Done when: each is ported as people ask (S each), or by item 26.
28. **Paste style.** Why: copy only a key's lights. Where: `operations/paste-keys.ts`, `ui/keymap/useKeyClipboard.ts`. Done when: Paste style pastes scene cells only. S.
29. **Another board's keys on the clipboard.** Why: Glove80 ↔ Go60 copies by row name and thumb. Where: `operations/clipboard.ts`, `model/boards/transfer.ts`, `model/key-grid.ts`. Done when: a Go60 paste of Glove80 keys keeps their shape or is refused whole, in GLIDE's words. M.
30. **Key colours, labels and icons.** Why: an imported GLIDE layout loses its key decorations (`config/decorations.ts`). Where: beside the keys, as labels and add-ons (ADR 0020, 0028); the canvas. Done when: decorations round-trip and show on the canvas. M.
31. **Check my layout.** Why: one list of what looks wrong, with a way to each. Where: Guard's rules, `workbench/usage.ts`, `config/saved-check.ts`; GLIDE `dev/core/checks/`. Done when: the window lists unreachable layers, unused behaviors and keys that send nothing. M, after item 7.
32. **Printing and pictures.** Why: a cheat sheet per layer. Where: key faces (`ui/keyface/`); GLIDE `dev/ui/printSheet.jsx`. Done when: print and PNG for a layer. M, after item 30.
33. **Board conversion with your own mapping.** Why: Convert to Go60 moves keys only by the built-in map. Where: Layout properties, `model/boards/`. Done when: the mapping can be edited and saved. M.
34. **Theme editor.** Why: your own colours. Where: `ui/theme/themes.ts`. Done when: a theme can be made, undone and saved, with contrast warnings. M.
35. **A layout's language.** Why: symbol layers converted for another typing language. Where: `ui/locale.ts`, an operation. Done when: the top bar shows and changes it. M.
36. **GitHub import.** Why: open a layout file by pasting its link. Where: the document tools' import. Done when: a public TOML or MoErgo JSON opens from its URL. M.
37. **Read-only code dock.** Why: see the layout file beside the canvas. Where: `workbench/key-report-file.ts`. Done when: it shows the open layer's file text. S.
38. **Other-layout conversion.** Why: bring a layout from another keyboard. Where: a parser per format. Done when: one format other than MoErgo's opens. L.

## Product

39. ~~**A new Go60 layout.** Why: New layout always makes a Glove80. Where: `App.tsx`, `ui/ConnectScreen.tsx`; `openOfflineBoard("go60")` is ready. Done when: New layout offers both. S.~~ #99
40. **Move messages that stay in the canvas pill.** Why: "Move cancelled" and the wait messages stay until another replaces them. Where: `ui/keymap/useKeyMoves.ts`. Done when: the next action clears them, or they are toasts. S.
41. ~~**A macro that runs a macro names it.** Why: its row reads "tap TriggerMacro…". Where: `macroPreview` (`model/macros.ts`). Done when: the row names the macro it runs. S.~~ #119
42. **The rest of the words into the table.** Why: 13 screens are only partly in both voices. Where: `ui/terms.ts`, `docs/wording.md`. Done when: each screen in `docs/wording.md` says Uses or Plain. S per screen.
43. **Touch drag-select.** Why: on touch, Select picks one key per tap. Where: `ui/keymap/useKeySelection.ts`. Done when: a drag selects on a touch device. S.
44. **Layer reachability in the layer manager.** Why: the per-layer list went with the old Usage screen. Where: `workbench/usage.ts`, `ui/sidepanel/`. Done when: decided, and shown or dropped. S.
45. **The older combo editor.** Why: Behaviors → Combos is the only place to choose action or position matching and see every combo. Where: `ui/advanced/CombosTab.tsx`, the keymap's combo focus. Done when: what it does moves to the keymap and the tab is gone. M.
46. **Maintenance mode and the split link, live.** Why: rules on them preview as unknown. Where: `session.device.maintenanceMode()`, `splitTransport()`, `state.device`. Done when: a screen needs them and they are read at connect and refreshed. S.
47. ~~**Key groups and add-ons for more boards.** Why: Flows know only the boards the registry knows; the Glove80's touchpads are not drawn. Where: `model/boards/`, `ui/canvas/`. Done when: a profile can be marked by the person and kept in the layout; touchpads drawn when fitted. M.~~ #107, #108
48. **WebMCP behind a flag.** Why: an assistant calls what a click calls. Where: `operations/catalog.ts`, `operations/describe.ts`. Done when: the catalog is offered as WebMCP tools behind a flag. M, after item 3.
51. ~~**Put on a layer says where the lights went.** Why: after RGB Studio's Put in Draft nothing says to press Send, so the keyboard does not change and it looks broken (RGB scheme report, section 3). Where: `ui/properties/StudioOutput.tsx`, `ui/terms.ts`. Done when: Draft says "added to the draft, press Send" and Live says what was sent; a click test in both modes. S.~~ #120
52. ~~**The scene-cell budget, shown.** Why: every layer's per-key lights share one table of cells (160 on the Glove80 and Go60), and "needs 204 scene cells; the keyboard holds 160" said neither which layers hold them nor what to do (RGB scheme report, sections 1 and 3). Where: `model/lighting/scene-budget.ts`, `operations/lighting.ts`, RGB Studio, RGB Lighting → Layers. Done when: the limit (from capabilities) and each layer's cells are shown, the refusal names the layers and how to free room, and the offline boards hold what the MoErgo build holds. S.~~ #121
53. ~~**A long layer-lights send says how far it is, and why it stopped.** Why: "Sending… 40 left" counted changes and stood still for the whole send, then a commit the keyboard did not answer in 120 s closed the link with a protocol error (RGB scheme report, sections 1 and 3). Where: `session/link-lighting-reads.ts` (`replaceInChunks`), `sync/write.ts`, `workbench/draft/send.ts`, `ui/draft/`. Done when: the spinner counts the cells left and says when the keyboard is storing them, and a timeout says, leading with the consequence, that nothing was saved and the draft is kept. S.~~ #122
54. ~~**Say when the firmware has no Custom effect.** Why: the Custom effect (option 13) is only in an open moergo-rmk pull request; on a build without it RGB Studio fell back to layer lights without a word, and those are drawn over the running effect (RGB scheme report, sections 2 to 4). Where: `ui/properties/StudioOutput.tsx`, `useStudio.ts`, ADR 0050. Done when: Studio says the firmware's effect count and that Custom needs a build with it, and offers to turn the effect off so the stored lights show alone. S.~~ #123

## Parked

49. **More RMK keyboards.** Waits on a conversation with colonelpanic8 about upstreaming the fork's Rynk additions: `docs/more-rmk-keyboards.md`.

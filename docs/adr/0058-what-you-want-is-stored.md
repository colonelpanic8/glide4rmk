# 0058. What you want is stored: `state.want` is a `KeyboardImage`

**Status:** Accepted

**History:** Accepted. Does the last step of P2 (ADR 0032) and the step ADR 0018 left for later ("the duplicate fields become selectors of `want`"); replaces in part ADR 0018 (where what you want lives) and ADR 0032 (what stays outside the groups). Todo 15.

## Context

ADR 0018 made the draft the difference between two images, but only `base` is stored. What you want lives in about thirty fields beside it (`layers`, `encoders` as a `layer:id` record, the slot tables, `macroOps`, the settings, a lighting draft per layer, the rule draft, the pointing draft, the wanted parts inside `lightingState`, `lightingOutputMode`, `lightingExtension` and `extensionParams`), and `wantOf`/`withWant` (`workbench/draft/want.ts`) translate in both directions on every edit, read and Undo. `draftOf` memoises on a list of 24 field names kept in step by hand. A new keyboard item touches the image, a state field and the bundle's, `initial-state.ts`, three places in `want.ts`, reducer cases, a planner and a writer; a missed line in `want.ts` is a silent draft bug (`docs/architecture-evaluation.md`, idea 1).

## Decision

- **`state.want: KeyboardImage` is what you want.** Every edit, commit, Undo, discard and read sets it; nothing else holds a wanted value. It keeps only what the keyboard keeps: a part `base` lacks is absent from it, and layer names stay empty when the keyboard keeps none.
- **Gone from the state:** `layers`, `encoders`, `combos`, `morse`, `forks`, `macroOps`, `behavior`, `behaviorOptions`, `morseProfiles`, `morseHoldTriggerPositions`, `autoMouseLayers`, `layerMetadata`, `defaultLayer`, `effectProgram`, `scenePolicy`, and the three drafts `layerDrafts`, `runtimeConditionalDraft`, `pointingDraft`, with the base copies `scenes`, `runtimeConditionalScenes` and `pointingConfig` (read `state.base`). A layer's lighting draft is that layer's cells in `want.scenes`.
- **Reports stay, without their wanted parts.** `lightingState`, `lightingOutputMode`, `lightingExtension`, `lightingExtensionLayers`, `extensionParams` and `lightingControls` are what the keyboard last reported, counters, revisions, names and ranges included, and nothing writes a wanted value into them; the wanted value of each (`want.lightingState`, `wakeLayers`, `extension`, `extensionOverlay`, `effectParams`) is read through one selector each in `model/wanted.ts`, which puts them together as the screens read them today. Capacities (`morseProfileCapacity` and the like) and the firmware's compiled tables stay as they are.
- **Read `state.want`, or a selector where the image's shape is not the screen's** (`layerMetadataOf`: null when the keyboard keeps no names; `morseProfilesOf`: the used slots; the report selectors above). `wantOf` goes, and `withWant` only sets `state.want` (kept to what the keyboard keeps); it and the functions that follow a read (`withBase`, `withRead`, `withStored`, `draftWithBasis`) live, on images, in `workbench/draft/base.ts`. The opening image is built from the connect bundle once (`imageOfBundle`, `workbench/initial-state.ts`). `draftOf` memoises on `base` and `want` alone.
- **Tests** give what you want as `state.want` to `testState` (`src/test/state.ts`), which puts it over the opened image.
- **In steps, each green:** the state holds `want` and the old fields follow it, read only; then the core and the screens read `want`; then the old fields and `want.ts` go. Behaviour is unchanged at every step; the suite and the session contract (`src/session/contract.ts`) prove it.

## Alternatives

- Selectors over the old fields (ADR 0018's "module by module"): the fields stay the source, so `want.ts` stays and so does the threading.
- The lighting reports inside the image: they are not stored by the keyboard, so Send would compare and write counters.

## Consequences

- A new keyboard item is a field of `KeyboardImage`, its read, a planner and a writer entry; nothing in the state, `initial-state.ts` or the reducer.
- Screens that read a lighting report read a selector instead of a field; the report's own fields are no longer a place a wanted value can hide.

## Kept true by

`src/workbench/draft/changes.test.ts`, `src/workbench/draft/history.test.ts`, `src/workbench/draft/send.test.ts`, `src/workbench/workbench.test.ts`, `src/session/contract.test.ts`

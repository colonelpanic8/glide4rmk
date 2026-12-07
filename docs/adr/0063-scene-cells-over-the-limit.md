# 0063. A layout over the scene-cell limit opens, and can only shrink

**Status:** Accepted

## Context

The keyboard keeps every layer's per-key lights in one table of scene cells, one per key and layer. The MoErgo build sets it to 160 on the Glove80 and the Go60 (`BOARD_SCENE_CAPACITY` in `glove80-rmk`/`go60-rmk`, `crates/*/src/central.rs`), reports it in the scene status (rmk `host/rynk/handlers/lighting.rs`, `GetLightingSceneStatus`) and refuses a replace with more (`BeginLightingSceneReplace`; `SceneTable::set`). A connected keyboard never holds more. A layout file can: a GLIDE layout has no such limit, since ZMK compiles every key's lights into the firmware. The offline board grew its table to fit the file, so a 204-cell file opened as a board that holds 204, said nothing, and saved a layout the keyboard refuses. Every lighting operation also refused any change while the cells were over the limit, clearing a layer included, so such a layout could not be brought under it.

## Decision

- **The offline board holds what its build holds**, the `sceneCells` of its profile (`model/boards/`), never grown to fit the file (`session/offline/board.ts`). A file with more opens with all its cells, and the budget line says how far over it is.
- **A change needs room only when it adds cells beyond the capacity** (`needsRoom`, `model/lighting/scene-budget.ts`): over the limit with more cells than before. A change that frees cells always passes, so a layout over the limit is brought under it a layer at a time. The lighting operations, Paste layers, the Magic layer and RGB Studio's Put use this one rule.

## Alternatives

- Refuse to open a file over the limit: the layout is lost to the editor that could fix it.
- Drop cells on open: which ones is the user's choice, not ours.

## Consequences

- An offline board may report more stored cells than its capacity; a keyboard never does, and the session contract keeps holding keyboards to it.
- Sending a layout still over the limit to a keyboard is refused by the keyboard; the budget line has said so before.

## Kept true by

`src/model/lighting/scene-budget.test.ts`, `src/operations/lighting.test.ts`, `src/session/offline/glove80.test.ts`

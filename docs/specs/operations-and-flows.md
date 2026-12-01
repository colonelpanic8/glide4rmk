# Operations and Flows

Every bulk change is a named, pure function from one image of the keyboard to the next; a Flow is a script that returns calls to them. Decisions: ADR 0019, 0020, 0025, 0027, 0031.

## What it promises

- **An operation** is `run(image, input, facts) → { ok, image } | { ok: false, message }` (`src/operations/types.ts`). It reads nothing and writes nothing: no session, no file, no screen (`src/architecture/boundaries.ts`). `facts` is what the keyboard is but does not store (columns, capacities, compiled lighting, active layers).
- **The catalog** (`src/operations/catalog.ts`) lists every operation with its inputs described as data. Names follow GLIDE's where GLIDE has the operation (`set_keys`, `add_behavior`, `update_behavior`, `add_layer`, `rename_layer`); the former names `create_behavior` and `set_behavior` still run. Today: keys (`set_keys`, `swap_keys`, `set_key_timing`), combos (`set_combos`, `rename_combo`), layers (`add_layer`, `rename_layer`, `move_layer`, `delete_layer`), lighting (`set_key_light`, `set_key_effects`, `set_layer_lights`, `clear_layer_lights`, `set_connection_key`, `set_battery_bar`, `set_magic_layer`, `run_effect_program`), `apply_transform`, behaviors (`add_behavior`, `update_behavior`, `set_timing_profile`, `set_hold_triggers`, `rename_behavior`, `delete_behavior`, `delete_unused_behaviors`) and the clipboard (`paste_behaviors`, `paste_keys`, `paste_layers`, `paste_combos`).
- **Applying one is always the same** (`io.apply`, `applyOperation` in `src/workbench/apply.ts`): run it on what you want, Guard judges the result whole, it becomes one commit and one Undo step, and the mode decides when it is written; in Live it is all or nothing.
- **A Flow** is a `.flows` file (GLIDE's TOML with a jq script; [flows/README.md](../../flows/README.md)). The script reads `describe(image, board)` (`src/operations/describe.ts`): the layers as rows of the keyboard's own actions and the board's key groups, with a jq library in front (`src/operations/flows/library.ts`). It returns operation calls; `fold` runs them one after the other on the same image, and the first that fails stops the run, so a Flow changes all it asked for or nothing (`src/operations/flows/fold.ts`). The result is committed like an operation (`src/workbench/flows.ts`).
- **jq runs sandboxed** in a worker with a time limit in the browser, in Node in tests (`src/operations/flows/jq.ts`). A file that is not a GLIDE4RMK Flow, or breaks a rule, is refused with a sentence naming it (`file.ts`). A run's log holds names, counts and reasons, never keys (`log.ts`).

## Files

`src/operations/` (one file per family; `catalog.ts`, `describe.ts`, `inputs.ts`, `guard-input.ts`), `src/operations/flows/`, `src/workbench/apply.ts`, `src/workbench/flows.ts`, `flows/shared/`.

## Tests

`src/operations/operations.test.ts`, `flow-operations.test.ts`, `describe.test.ts`, `behaviors.test.ts`, `lighting.test.ts`, `magic-layer.test.ts`, the `paste-*.test.ts`; `src/operations/flows/flows.test.ts`, `library.test.ts`, `browse.test.ts`; `src/workbench/apply.test.ts`, `flows.test.ts` and one `flows-*.test.ts` per shipped Flow.

## Known limits

- The condition rules' Apply is not an operation yet (todo 1). A file import is a commit, not an operation, by decision (ADR 0023).
- `makeIo` judges nothing unless given Guard, so a caller other than the screen is unguarded (todo 3); WebMCP waits on it (todo 48).
- GLIDE's own Flows are rewritten by hand (todo 26, 27).

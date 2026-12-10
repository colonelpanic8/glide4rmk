# The reference graph and how each behavior is used

Who refers to what, worked out in one place, so the usage report, Guard, layer reachability, layer rewrites and delete all read the same facts. Decisions: ADR 0003, 0053, 0061.

## What it promises

- **One edge table.** `src/domain/sources.ts` (`EDGE`) has one row per place a reference can live: keymap cells, encoders, combos, forks, morse slots and macros. Each row finds its owners and the references each holds. A new place a reference can live is one new row there and nowhere else. Which actions carry a layer is one table too (`LAYER_VARIANTS`), read by the graph and by the layer rewrites (`mapKeyActionLayers`).
- **The graph is derived,** never stored: `buildGraph` (`src/domain/graph.ts`).
- **Questions are plain functions over it** (`src/domain/queries.ts`): `attributedEdges`, `activators`, `reachableLayers`, `referencedBy`, `dangling`, `slotUses`.
- **One answer for how a behavior is used** (`slotUses`). A use is a key on any layer, an encoder either way, a combo's action, a tap pattern's taps and holds, a fork's outputs, a macro's steps and a tap-hold's profile, each through the tap patterns and macros between. Not a use: a combo's or a fork's trigger, the default profile, a profile's hold-trigger keys. A fork applies everywhere and is always used.
- **What turns a layer on** (`activators`, `reachableLayers`): a key, an encoder, a combo's or a fork's output, a tap pattern's or a macro's steps through them. A combo's or a fork's trigger turns no layer on (ADR 0061): it is what you press, not what is sent. It still refers to what it names, so a trigger naming a missing layer or slot is a broken reference (Guard stops it, the report warns).
- **The usage report** (`src/workbench/usage.ts`, `analyzeUsage`) reads the graph: where every layer and slot is referenced, which are unused, which layers cannot be reached from the default layer. The Behavior Library's count and its verdict ("3×", "not used", "used only by unused ones") come from it, so they cannot disagree.
- **Guard reads it** (`src/domain/guard.ts`): only what a change itself breaks is reported, layer by layer: a layer that moved is judged in its new slot (ADR 0011).
- **Check my layout reads it** (`src/workbench/layout-check.ts`): inspects the whole wanted layout for broken references, unreachable layers, keys that send nothing, combo problems, unused or non-firing behaviors, and saved-file round-trip issues.

## Files

`src/domain/sources.ts`, `graph.ts`, `refs.ts`, `queries.ts`, `guard.ts`; `src/workbench/usage.ts`, `layer-impact.ts`, `layout-check.ts`, `layout-check-keys.ts`, `layout-check-types.ts`, `layout-check-saved.ts`; `src/layers/management.ts`.

## Tests

`src/domain/graph.test.ts`, `sources.test.ts`, `guard.test.ts`; `src/workbench/usage.golden.test.ts` (golden cases: do not regenerate them to make a change pass), `usage.kinds.test.ts`, `usage.sites.test.ts`, `usage.test.ts`, `layer-impact.test.ts`, `behavior-rows.test.ts`, `layout-check.test.ts`; `src/layers/remap.golden.test.ts`.

## Known limits

- Not yet rows of the table: a combo's scope layer in the rewrite, tri-layer, pointing overrides, auto-mouse layers, lighting scenes and rule conditions, wake masks; the layer rewrite handles them itself.

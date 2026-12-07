# 0061. A trigger turns no layer on

**Status:** Accepted

**History:** Accepted. Amends ADR 0053, which left open whether a combo's or a fork's trigger counts as a way to a layer (todo 7).

## Context

ADR 0053 settled that a combo's or a fork's trigger is no use of a behavior: it is matched against what a key does, never performed. The graph still counted a trigger as a layer activator, so a combo with `MO(1)` among its trigger keys made layer 1 "reachable", Guard asked nothing when the last real key to layer 1 was overwritten, and Key details and the usage report listed the combo as a way to the layer. A trigger is what you press; pressing it with the combo's other keys sends the combo's output instead, and pressing it alone is the key itself, which the graph counts already.

## Decision

- **What turns a layer on is what a combo or a fork sends** (its output), which the graph already counted. Its trigger keys are not a way to a layer.
- **The graph keeps a trigger's references, marked `trigger`** (`domain/sources.ts`), so a trigger that names a layer or slot that does not exist is still a broken reference: Guard stops it, and the usage report warns of it.
- **`activators` and `reachableLayers` skip trigger entries** (`domain/queries.ts`, one function, `layerTurnedOn`), also when the trigger is a tap pattern whose taps or holds name the layer. Guard (`domain/guard.ts`), the usage report (`workbench/usage.ts`) and Key details (`workbench/key-report.ts`) read those two functions, so they judge the same way.

## Alternatives

- Count a trigger as an activator (the state before): a layer whose only way in was a combo's trigger key looked reachable, and Guard did not ask when that way went.
- Count a trigger only when its key is bound somewhere: the key on the layer is already its own activator, so the trigger adds nothing.

## Consequences

- Thirty-six golden usage cases changed, each only in a layer's activators, whether it is reachable and the warnings that follow from that (the golden test says so); every warning of a reference to something missing stayed.
- A layer reached only through a trigger is now unreachable: Guard asks when a change leaves it so, and the report warns.

## Kept true by

`src/domain/graph.test.ts` ("what turns a layer on"), `src/domain/guard.test.ts`, `src/workbench/usage.golden.test.ts`

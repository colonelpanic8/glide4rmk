# 0053. One answer for how a behavior is used

**Status:** Accepted; amended by 0061

## Context

How a behavior is used was worked out in three places: the usage report counted places (`workbench/usage.ts`), the reference graph gave the used / only-by-unused / unused verdict (`domain/queries.ts`), and `behaviorUses` (`operations/behaviors.ts`) asked the graph again for delete. A library row took its count from the first and its verdict from the third, so "3×" and "not used" could disagree. The graph also missed uses: a macro another macro runs ("not used", and Delete N not used removed it from under the macro that runs it), a key on an encoder, and a profile's places (always empty). And it counted a combo's or a fork's trigger as a use, though a trigger is only matched against what a key does.

## Decision

- **A use is:** a key on any layer, an encoder (either way it turns), a combo's action, a tap pattern's taps and holds, a fork's outputs, a macro's steps, a tap-hold's profile (the TapHold action's third field), each through the tap patterns and macros between. **Not a use:** a combo's or a fork's trigger, the default profile (255), a profile's hold-trigger keys. A fork applies everywhere: always used.
- **The graph knows all of them** (`domain/sources.ts`): encoders are owners, a macro's steps are an indirect slot as a tap pattern's actions are, and a trigger's references are marked `trigger`. `attributedEdges` passes references on through tap patterns and macros, however deep; an entry reached through a trigger says so.
- **One function answers:** `slotUses(graph)` (`domain/queries.ts`) gives every behavior slot its verdict and the places that use it. The usage report (`analyzeUsage`) gives each slot its places, count, verdict and what it names from it; the library and All your behaviors read only the report; `behaviorUses` (delete, and Flows through `delete_unused_behaviors`) reads `slotUses` too.
- **Usage reads what you want** (`usageInputOf(wantOf(state))`), so it follows an edit in Draft before Send.
- The usage words (the badge, "N not used", Select all, Delete, Used by) are terms, in both voices.

## Alternatives

- Three answers (the state before): a row's "3×" and "not used" could disagree.

## Consequences

- Fourteen golden usage cases changed, each only because a trigger no longer counts (the golden test says which).
- A trigger still turned a layer on for reachability and activators (Guard's facts were unchanged); ADR 0061 settles that it does not.
- Guard sees encoders and the macros a macro runs, so deleting what only those use asks first.

## Kept true by

`src/workbench/usage.kinds.test.ts`, `src/ui/behaviors/usage.click.test.tsx`

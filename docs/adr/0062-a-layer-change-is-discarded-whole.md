# 0062. A layer change is discarded whole

**Status:** Accepted

**History:** Accepted. Settles todo 8.

## Context

A layer move, delete or add rewrites every reference to a layer whose slot changes (`layers/management.ts`): keys on every layer, encoders, combos, tap patterns, forks, the tri-layer and auto-mouse settings, pointing overrides, wake layers and the lock and battery lights. Review & send showed the layer change as one line with the keys, encoders and lights of the layers that changed slot counted in it. Everything else it rewrote stood in its own groups. Discarding the layer change put the layers back but left those, so a combo, a tap pattern or a key on Base named the slot a layer had been moved to, which now held another layer. Discarding one of those groups alone set it to the keyboard's value, which under the new order also named the wrong layer. The state does not keep the rewrite's order, so the draft could not tell what the change had done.

## Decision

- **The layer change is read from the two pictures** (`workbench/draft/layer-change.ts`): each layer you want is matched to the keyboard's by name (a layout's names are unique; one renamed in place keeps its slot), which gives the slot mapping forward and back.
- **One set of rewrite rules.** `layers/management.ts` exports how each part names a layer (`remapCombo`, `remapMorse`, `remapFork`, `remapEncoder`, …); `planLayerRewrite` is built from them, and the draft applies them one item at a time.
- **What the change only rewrote goes with it.** A drafted item whose keyboard value, mapped forward, is what you want is counted in the layers line and has no group of its own.
- **Discarding the layer change** (`discardValues`, `workbench/draft/changes.ts`) sets its items to the keyboard's, and maps every other drafted item back, so an edit made since keeps naming the layer it named. An item that names a layer the discard takes away (an added one) goes back to the keyboard's.
- **Discarding another group while the layer change stays** sets each item to the keyboard's value mapped forward, so it names on the new order the layer it named on the keyboard.
- **`io.discard(group)`** sets those values as one step of the history; the `draftRevert` action is gone.

## Alternatives

- Keep the rewrite's order in the state and compose it across commits: a field that Undo, a kept draft and every read would have to keep in step, for what the layer names already say.
- Revert every drafted item that names a moved layer: an edit made after the move would be lost with it.

## Consequences

- No discard leaves a reference pointing at a slot a layer was moved to.
- Where a keyboard holds two layers with the same name, the first unmatched one is taken; a layout GLIDE4RMK made never has two.
- Macros were not rewritten by a layer change at first; a macro step that turns a layer on now follows it (`remapMacros`), and is folded and mapped back like the rest.

## Kept true by

`src/workbench/draft/layer-change.test.ts`, `src/workbench/draft/changes.test.ts`, `src/ui/draft/ReviewWindow.click.test.tsx`

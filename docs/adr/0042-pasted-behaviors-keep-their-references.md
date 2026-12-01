# 0042. Pasted behaviors keep their references

**Status:** Accepted

## Context

Behaviors copy and paste as text (ADR 0020): a tap pattern, a fork, a macro or a profile, each with its name and description, pasted into the first free slot of its kind. Behaviors refer to one another by slot: a tap pattern's action can run a macro, a fork's trigger and outputs can hand over to a tap pattern, run a macro or use a profile. A tap pattern and the macro it runs, copied together and pasted, landed in new slots, but the tap pattern still ran the macro's old slot: on another keyboard a different macro or none, on the same one the original instead of the copy (todo #22). GLIDE's Magic Clipboard carries what keys use with them and keeps it connected; this is that rule for the behaviors list, and the first step towards it.

## Decision

- **The text says where each behavior came from.** Copy writes each behavior's slot beside its kind and value. The format stays `rynkbench.behaviors` version 1: the slot is an added field, and a text without it pastes as before, without remapping.
- **Paste places, then remaps.** `paste_behaviors` first picks a free slot for every behavior (none placed when one does not fit), then points every reference from one pasted behavior to another at the new slot, then places them. A reference to a behavior that was not copied stays as it was.
- **The domain does the walking.** `domain/sources.ts`, the one place that knows where a reference sits in an action, gives `mapKeyActionSlots`, `mapMorseSlots`, `mapForkSlots` and `mapMacroSlots` beside the layer mappers; the operation does not look inside actions itself.
- Still one operation: GLIDE4RMK Guard judges it once, whole, and it is one Undo step.

## Alternatives

- Paste each behavior on its own (the state before): a tap pattern pasted with its macro still ran the old slot.

## Consequences

- Copying a chain (a fork, the tap pattern it hands over to, the macro that runs) and pasting it gives a working copy of the chain.
- The key clipboard's pastes (`paste_keys` and on, `docs/details-and-clipboard-plan.md`) use the same mappers to carry the behaviors keys use.

## Kept true by

`src/workbench/paste-behaviors.test.ts`

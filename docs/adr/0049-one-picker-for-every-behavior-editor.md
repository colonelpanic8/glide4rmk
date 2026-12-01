# 0049. One picker for every behavior editor

**Status:** Accepted

## Context

The behavior editors had three pickers. The macro editor used Pick Key with layers and your behaviors listed above the keys, as GLIDE's `BindingPicker` does. The tap pattern and fork editors used the advanced editors' `SlotPicker`, with Keys, Mods and Layers tabs and no behaviors, so a pattern could not run a macro and a fork could not send one. The modifier chips only armed a modifier for the next key picked; GLIDE's add or remove it on the current key.

## Decision

- **One picker, `BehaviorPicker`** (`ui/behaviors/editor/`), for a macro step, a tap pattern's action and a fork's key and outputs: what it sends now in plain words, then Pick Key filling the pane with the modifier chips, search, the layers with how they switch, your behaviors and every key. It opens on the value: its tile bordered and scrolled to, a layer's way chosen and its layer bordered.
- **What a slot takes decides what is listed:** a step and a pattern send one action, so your macros are listed and tap patterns are not; a fork's key and outputs are whole keys, so tap patterns and Same as layer below are listed too.
- **The modifier chips edit the current key** when the value is a key (A, Alt+F4), everywhere Pick Key shows one, the key editor included (`withModifierToggled`, `ModifierChips.tsx`); on anything else they arm the next key, as before.
- `SlotPicker` stays for the advanced editors (a tap-hold's slots, a combo's output) only.

## Alternatives

- Three pickers (the state before): a tap pattern could not run a macro, a fork could not send one.

## Consequences

- A held modifier as a pattern's action shows as its modifier key; picking a modifier key there sends the key (the same on the keyboard).
- Every behavior editor's picker looks and works the same, and a change to Pick Key reaches all of them.

## Kept true by

`src/ui/behaviors/editor/editors.test.tsx`, `src/ui/behaviors/editor/MacroEditor.click.test.tsx`

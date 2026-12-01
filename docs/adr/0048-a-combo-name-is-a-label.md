# 0048. A combo's name is a label, kept with the layout

**Status:** Accepted

**History:** Accepted. Extends ADR 0020's labels to combos; ADR 0046's combo clip carries the name.

## Context

GLIDE's combo menu has Rename, and a combo's name shows on its card and in messages. RMK stores combos as numbered slots with no names, so GLIDE4RMK showed "C3". The TOML layout format already gives every `[[combo]]` table a `name` (the renderer makes up `combo 3`), and writes a table for every slot, empty ones too, so the n-th table is slot n, as for macros, morse entries and forks.

## Decision

- **A combo's name is a label** (`model/behavior-labels.ts`), kind `combos` beside the behaviors' kinds (`LabelKind`, `LABEL_KINDS`; the Behavior Library's `BehaviorKind` is unchanged). Name only; no description. It is on the slot the combo's card shows (the first, for a combo stored once per layer). `comboTitle` gives the name or "C3", and every card, menu, search, message and the clipboard bar uses it.
- **Kept where behavior labels are kept:** in `state.labels`, never sent to the keyboard; per keyboard in the browser; in a TOML file as its `[[combo]]` table's `name` (`config/behavior-labels.ts`; `combo 3` is no name). MoErgo JSON keeps it in the browser only.
- **An operation, `rename_combo` `{ slot, name }`** (`operations/combos.ts`): unique among combos (any case), empty for none; one Undo step. The name goes with its slot: `set_combos` forgets it when the slot is emptied and takes `name` back with a combo (a deletion's Undo); a label on a slot the keyboard holds nothing in is dropped on a read (`workbench/labels.ts`).
- **On the Magic Clipboard** the combo clip's `label` is the combo's title (`operations/clip-layers.ts`). A paste (`paste_combos`, and combos pasted with layers) gives a pasted combo that name, made free ("Nav 2"); a made-up title ("C3") is no name. The clip text's version does not change: older clips said "C3", which reads as no name.

## Alternatives

- Keep "C3": GLIDE's combo menu has Rename, and the TOML format already names every combo.

## Consequences

- A combo renamed and then cleared on the keyboard by another tool loses its name at the next read, as a behavior does.
- A combo literally named "C3" is pasted without a name.

## Kept true by

`src/ui/sidepanel/rename-combo.click.test.tsx`, `src/config/behavior-labels.test.ts`

# 0039. A combo is one combo, on the layers chosen

**Status:** Accepted

## Context

RMK's combos had one optional `layer`: a combo worked on one layer or on all of them. A combo for four of five layers was stored four times, using four of the keyboard's combo slots. rmk-rs/rmk#1487 gives a combo a layer mask (`layers = [..]` in keyboard.toml, `u32::MAX` for every layer); the RMK this workbench pins carries it. The workbench already read the mask and showed copies as one card, but Focus Mode offered only "Every layer" or one layer, and picking one deleted the copies.

## Decision

- **Layers are chosen as in GLIDE.** "Works on" is an "Every layer" switch and a chip per layer, by name (`ui/keymap/ComboLayerPicker.tsx`), in Focus Mode and in Behaviors → Combos. Turning a layer off a combo on every layer leaves it on every layer but that one. A combo never ends on no layer: the last layer turned off gives way to the layer in view, and so does turning "Every layer" off.
- **Every layer named is every layer.** When the chosen layers are all of the keyboard's, the combo is stored as every layer (`maskOfLayers`), so it also works on a layer added later.
- **A combo kept once per layer is stored once at its first change.** Its first edit in Focus Mode writes it to its own slot with all its copies' layers and empties the copies, as one change (`comboAsOne`); a toast says how many slots that freed. Looking at it changes nothing. Behaviors → Combos edits one slot and does not merge.

## Alternatives

- Every layer or one, a copy per layer (the state before): a combo on four layers used four slots.

## Consequences

- A combo on several layers uses one slot.
- A layout file from an older RMK, with a combo repeated per layer, still opens as one combo per group, and is stored once only when the combo is edited.
- A combo that matches actions is still captured on its lowest layer.

## Kept true by

`src/model/combos.test.ts`, `src/ui/keymap/ComboLayers.click.test.tsx`

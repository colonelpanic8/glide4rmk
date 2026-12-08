# Keymap

## Purpose

The main screen: the keyboard drawn as it is, one layer at a time, where a key is chosen, moved, copied and edited. Nothing here writes to the keyboard itself; every change goes through `io` and the mode decides when it is sent (ADR 0008, 0010).

## Diagram

```
+------------------------------------------------------------------------------+
| TOP BAR  name [props]  Open  Save▾  … Undo Redo   [chip: Draft · 3 changes]  |
+----------------+-------------------------------------------------------------+
| SIDE PANEL     |  Layer heading                        [ pill / clip bar ]   |
| Layers|Combos  |     +-----------------+     +-----------------+             |
| Behavior       |     |  left half      |     |  right half     |  hover card |
| Library >      |     +-----------------+     +-----------------+             |
|                +-------------------------------------------------------------+
|                | KEY EDITOR  key + slots | Pick Key | Switch Layer |          |
|                |  On Tap / On Hold / …   | Other Behaviors | Key lighting     |
+----------------+-------------------------------------------------------------+
```

With Settings → Key editor on Side, the editor is a column beside the keyboard.

## Parts

| Part | Files |
|---|---|
| Keyboard, layer heading, drag-to-move, key menu, hover card | `src/ui/keymap/KeymapCenter.tsx`, `src/ui/KeyboardCanvas.tsx`, `src/ui/canvas/`, `src/ui/keymap/KeyHoverCard.tsx` |
| Pill over the canvas (a move under way, what a move or paste did, the hint) | `src/ui/keymap/CanvasPill.tsx` |
| Clipboard bar (what is copied, Copy and Paste, the keys a paste would overwrite outlined) | `src/ui/clipboard/ClipboardBar.tsx`, `clip-bar` |
| Selecting keys (click, ⌘/Ctrl, Shift, drag), arrow keys | `src/ui/keymap/useKeySelection.ts`, `useArrowKeys.ts`, `src/model/key-selection.ts` |
| Key editor: the key, its behavior line, slots; tabs Pick Key, Switch Layer, Other Behaviors, Key lighting (Friendly: Key light) | `src/ui/keymap/EditorPanel.tsx`, `KeyEditor.tsx`, `KeyBehavior.tsx`, `editorTabs.ts`, `PickKey.tsx`, `SwitchLayer.tsx`, `OtherBehaviors.tsx`, `LayerLighting.tsx` |
| Key details window (Friendly, RMK, JSON) | `src/ui/keymap/KeyDetails.tsx`, `key-details` |
| Combo focus (a combo edited on the board) | `src/ui/keymap/ComboFocusCanvas.tsx`, `ComboEditor.tsx`, `combo-focus` |

## States

- **One key selected:** the editor shows it. **Several selected:** the editor edits the last; only Key lighting reaches all.
- **A move under way:** the pill says so; changing the layer cancels it.
- **Something on the clipboard:** the bar takes the hint's place.
- **No layer lighting on this keyboard:** no Key lighting tab and no colour in the key menu.
- **What the keyboard lacks, the key picker leaves out:** no Lighting tab and no lighting keys without lighting, no Bluetooth output keys without Bluetooth, no combo toggle without combos, no Macros or Tap patterns tab without them; a lighting key on a board without lighting opens on Keys (`ActionEditor.tabs.test.tsx`).

## Actions and messages

- Key menu (right-click, long press): the key's address and what it does, its colour (boards that store lights), Copy, Paste, "Show details…", "Same as layer below" (disabled: "It already is"), "Clear key" (disabled: "It does nothing already").
- Move messages in the pill: "Move cancelled", "Move cancelled: the layer changed" (todo 40: they stay until replaced).
- Every key write passes Guard; a stop or a question comes from Guard with its label ([STYLE-GUIDE.md](../../STYLE-GUIDE.md)).

## What adapts

Board geometry and labels come from the board's profile (`src/model/boards/`); the Key lighting tab and the key menu's colour from the lighting capabilities (`lighting.scenes`, `lighting.compiled`); On Double Tap from `keys.doubleTap`; Other Behaviors from the Behavior Library's kinds.

## Tests

`src/ui/keymap/KeymapCenter.click.test.tsx`, `key-editor-follows.click.test.tsx`, `paste-keys.click.test.tsx`, `clipboard.click.test.tsx`, `KeyDetails.click.test.tsx`, `KeyEditor.test.tsx`, `KeyHoverCard.test.tsx`, `LayerLighting.click.test.tsx`, `ComboLayers.click.test.tsx`, `useKeySelection.test.ts`; `src/ui/clipboard/ClipboardBar.click.test.tsx`; `src/ui/every-screen.test.tsx`.

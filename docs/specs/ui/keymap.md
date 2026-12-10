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
| Pill over the canvas (a move under way, a paste refused, the hint) | `src/ui/keymap/CanvasPill.tsx` |
| Clipboard bar (what is copied, Copy and Paste, the keys a paste would overwrite outlined) | `src/ui/clipboard/ClipboardBar.tsx`, `clip-bar` |
| Selecting keys (click, ⌘/Ctrl, Shift, drag), arrow keys | `src/ui/keymap/useKeySelection.ts`, `useArrowKeys.ts`, `src/model/key-selection.ts` |
| Key editor: the key, its behavior line, slots; tabs Pick Key, Switch Layer, Other Behaviors, Key lighting (Friendly: Key light) | `src/ui/keymap/EditorPanel.tsx`, `KeyEditor.tsx`, `KeyBehavior.tsx`, `editorTabs.ts`, `PickKey.tsx`, `SwitchLayer.tsx`, `OtherBehaviors.tsx`, `LayerLighting.tsx` |
| Why is this key lit? (the Key lighting tab's foot): the key's sources top first, each removed or turned off from its row | `src/ui/keymap/WhyLit.tsx`, `src/model/lighting/compositor.ts` (`keySources`), `src/ui/lighting/useLightActions.ts` |
| Key details window (Friendly, RMK, JSON) | `src/ui/keymap/KeyDetails.tsx`, `key-details` |
| Read-only code dock beside the canvas (open layer's TOML entry, or Rynk notation on boards without layout files; Copy and resizable pane) | `src/ui/keymap/CodeDock.tsx`, `src/ui/keymap/codeDockStore.ts`, `src/workbench/key-report-file.ts`, `src/config/toml-fragment.ts` |
| Combo focus (a combo edited on the board) | `src/ui/keymap/ComboFocusCanvas.tsx`, `ComboEditor.tsx`, `combo-focus` |

## States

- **One key selected:** the editor shows it. **Several selected:** the editor edits the last; only Key lighting reaches all.
- **A move under way:** the pill says so (a key picked up with Space: what Space and Escape do next); changing the layer cancels it.
- **Something on the clipboard:** the bar takes the hint's place.
- **No layer lighting on this keyboard:** no Key lighting tab and no colour in the key menu.
- **Read-only code dock open:** toggled from the top bar; sits beside the canvas with a resize handle (`ui/panes.tsx`, width remembered in `SETTING_KEYS.codeDockWidth`). Shows the open layer's `[[layer]]` entry cut from the rendered TOML file and updates live when switching layers or editing keys; boards without document tools fall back to Rynk notation row by row with a note. Copy writes to the system clipboard and never touches the key clipboard or layout.
- **Why is this key lit?** For the key the editor shows, on the layer shown: its status lights (Remove: those rules go), built-in status lights, its try-out light (Clear), its light on the layer (Remove: `clear_scene_cells` on that key; status lights stay), the built-in light, the effect and the background (Turn off: on every key, as the RGB Overview does). Built-in ones have no action. Nothing asks first; the message says "{source} removed from this key {where}". A key nothing lights says so.
- **What the keyboard lacks, the key picker leaves out:** no Lighting tab and no lighting keys without lighting, no Bluetooth output keys without Bluetooth, no combo toggle without combos, no Macros or Tap patterns tab without them; a lighting key on a board without lighting opens on Keys (`ActionEditor.tabs.test.tsx`).

## Actions and messages

- Key menu (right-click, long press): the key's address and what it does, its colour (boards that store lights), Copy, Paste, Paste style (boards that store lights: only the copied keys' lights, each key's scene cell or none, never what the keys do; `paste_key_style`; disabled until keys are copied, or when they were copied without lights), "Show details…", "Same as layer below" (disabled: "It already is"), "Clear key" (disabled: "It does nothing already").
- A move that ends without moving anything is a toast: "Nothing moved: the move was cancelled", "Nothing moved: the layer changed", "Nothing moved: the key was dropped where it was"; a swap or copy is a toast naming both keys. The pill keeps only what is under way, and a refused paste until the next copy or paste (`key-moves.click.test.tsx`).
- Every key write passes Guard; a stop or a question comes from Guard with its label ([STYLE-GUIDE.md](../../STYLE-GUIDE.md)).

## What adapts

Board geometry and labels come from the board's profile (`src/model/boards/`); the Key lighting tab and the key menu's colour from the lighting capabilities (`lighting.scenes`, `lighting.compiled`); On Double Tap from `keys.doubleTap`; Other Behaviors from the Behavior Library's kinds.

## Tests

`src/ui/keymap/KeymapCenter.click.test.tsx`, `key-editor-follows.click.test.tsx`, `paste-keys.click.test.tsx`, `clipboard.click.test.tsx`, `KeyDetails.click.test.tsx`, `CodeDock.test.tsx`, `CodeDock.click.test.tsx`, `KeyEditor.test.tsx`, `KeyHoverCard.test.tsx`, `LayerLighting.click.test.tsx`, `WhyLit.click.test.tsx`, `ComboLayers.click.test.tsx`, `useKeySelection.test.ts`; `src/ui/clipboard/ClipboardBar.click.test.tsx`; `src/ui/every-screen.test.tsx`.

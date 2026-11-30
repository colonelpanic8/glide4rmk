# Details and the Magic Clipboard: plan

Two GLIDE features for the key menu and the lists: a read-only details window, and the Magic Clipboard. GLIDE's sources: `dev/ui/keyDetails.jsx`, `dev/core/zmk/keyReport.js`, `dev/ui/keyMenu.jsx`; `docs/specs/magic-clipboard.md`, `dev/ui/groupClip.js`, `dev/core/integrity/clipboard.js`, `clipboardMulti.js`, `dev/core/boards/keyGrid.js`.

## Details

GLIDE has a details window on keys only. GLIDE4RMK has it on keys (ADR 0041): one report in `workbench/`, three views (Friendly, RMK, JSON).

| Next | What it shows | Built from | Size |
| --- | --- | --- | --- |
| Layer details (layer row's menu) | name, what turns it on, keys bound, combos limited to it, its lights, the `[[layer]]` table | `layerReferences` (`workbench/usage.ts`), `activators` | S |
| Combo details (combo row's menu, combo card) | keys, output, layers, twins, the `[[combo]]` table | `model/combos.ts`, `arrayEntries` | S |
| Behavior details (All your behaviors row) | the row's places already; add the file table and JSON | `ui/behaviors/library.ts`, `arrayEntries` | S |
| Notes on a key | what Check my layout says about it | waits for Check my layout (`docs/glide-parity-plan.md`) | — |

Each is its own small PR with a builder test on TailorKey; the window (`ui/keymap/KeyDetails.tsx`) takes a report and its views, so it is shared.

## Magic Clipboard

### What GLIDE's does that GLIDE4RMK's does not

GLIDE4RMK copies **the selected keys on one board** (the gestures in `ui/keymap/useKeyClipboard.ts`, the plan in `operations/clipboard.ts`, the text in `model/clip.ts`, the shape in `model/key-grid.ts`, the paste `paste_keys`; ADR 0043): JSON `rynkbench/keys` v2 on the system clipboard with the behaviors the keys use, a copy kept in the page when the browser refuses; v1 one-key clips still paste. Behaviors copy and paste as text in All your behaviors (`ui/behaviors/clip.ts`, operation `paste_behaviors`, `operations/behavior-text.ts`). GLIDE's adds (all of it now on the same board, but Paste style):

- **Groups of keys that keep their shape**: the top-left copied key lands on the key you paste on, every other keeps its row and column distance; thumbs go to the same thumb on the right hand; Glove80 ↔ Go60 both ways; all or nothing when a key would land off the keyboard; the pasted keys are selected after.
- **Everything the keys use travels with them**: behaviors and the behaviors those use. Into the same layout they are reused; into another, compared deep and reused only when identical, else copied under a free name.
- **Layer references by name**, so `MO(Symbol)` keeps meaning Symbol wherever it lands.
- **Layers** (pasted as a new layer, with the combos only on it and its touchpad settings), **combos** (a copy into the same layout opens the editor to pick other keys; clashes ask or are skipped) and **groups** of either, picked with Ctrl or ⌘ in the lists.
- **Paste style**: only a key's colours.
- **The clipboard bar**: what is on it (a small picture of the copied keys), the keyboard it came from, Copy and Paste side by side, and the keys a paste would overwrite outlined while you point at Paste.
- **One clip format**, versioned JSON; a clip from another version is refused; a toast says what was renamed, reused, emptied or skipped. Every paste is one Undo step and is checked whole before anything changes.

### How it maps onto RMK

- **A paste is an operation.** `paste_keys`, `paste_layers` and `paste_combos` join `paste_behaviors` in `operations/`: image in, image out, so `io.apply` commits it once, GLIDE4RMK Guard judges it whole (`guardJudge`), it is one Undo step, it waits for Send in Draft and goes through Send's path in Live. Nothing is written key by key.
- **Slots, not names.** RMK keeps behaviors in numbered slots with fixed room (tap patterns, forks, profiles, combos; macros in bytes, `macro_storage_size`). A copied behavior takes the lowest free slot; a paste with too little room is refused whole, saying what is short. Names live in the layout's labels (ADR 0020) and travel in the clip; a pasted copy gets the free `name 2`.
- **Layers are fixed.** A keyboard has `num_layers` slots, so a layer is pasted onto a vacant one (layer metadata says which are occupied), or over a chosen one after asking; it is never "added". References are remapped with `mapKeyActionLayers` (`domain/sources.ts`), by name through layer metadata.
- **Shape from the board.** Rows and columns come from the board's geometry (`model/keyboard.ts`, `model/boards/`); Glove80 ↔ Go60 from the boards' transfer map (`model/boards/transfer`), the one migration already uses. No board is named outside its profile (ADR 0037).
- **Lights travel with keys** as scene cells by LED, as Paste style; status lights are rules (ADR 0035) and stay where they are.
- **The system clipboard, not browser storage.** GLIDE shares a clip between tabs through `localStorage`; GLIDE4RMK keeps nothing there by hand (`ui/settings.ts`). The system clipboard already reaches other tabs, other apps and a note; the page keeps a copy when the browser refuses, as today.
- **Text it reads**: the v2 clip; the v1 `rynkbench/key-action` (one key, still pasted); behaviors text (`paste_behaviors`). Later: a token in layout-file syntax (`MT(KC_A,LGui,hrm)`), parsed by the document tools.

### What does not carry over

- ZMK-only parts: custom code, DTS behaviors without a Rynk equivalent, ZMK Studio.
- Mixing boards with different matrices for layers and combos: key numbers mean other keys there, as in GLIDE.
- Compiled-only firmware settings (mouse layer scaling, a board's own status lights): not in the image, so not in a clip.

### Pull requests, in order

1. ~~**Key details** (ADR 0041).~~ #58.
2. ~~**The key clipboard leaves `ui/`.** The clip format and its parsing to `model/clip.ts`; the plan (what a copy takes, where a paste lands, whether it still targets the key) to `operations/clipboard.ts` beside `operations/keys.ts`; `useKeyClipboard` keeps the gestures and calls `io`. No change anyone sees (`docs/architecture-review.md`, duplicated logic).~~ #61.
3. ~~**Several keys, same board**: clip v2, `paste_keys` with the behaviors they use, shape kept, all or nothing, pasted keys selected. Ctrl/⌘ C and V and the key menu say how many. The behaviors go with the slot mappers `paste_behaviors` uses (ADR 0042); a pasted timing profile brings its hold-trigger positions, which a behaviors paste still leaves behind.~~ #62, ADR 0043.
4. **Another board's keys**: rows by name and thumbs by the boards' map; the refusals GLIDE words.
5. ~~**Combos**: Copy in a combo row's menu and the combo card; `paste_combos`; a copy into its own layout opens the editor.~~ PRNUM, ADR 0046.
6. ~~**Layers**: Copy in the layer menu; `paste_layers` onto a vacant layer, with the combos only on it.~~ PRNUM, ADR 0046; with behaviors on the same clipboard, groups in the lists, and Duplicate replaced by Copy and Paste.
7. ~~**The clipboard bar** and the paste-target outline.~~ #64, ADR 0045.
8. **Paste style** (lights only).

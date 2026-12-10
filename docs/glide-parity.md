# GLIDE parity ledger

What GLIDE4RMK took from GLIDE, feature by feature: GLIDE's files (in `moosylog/glide-src`, the source; `moosylog/glide` holds only builds), GLIDE4RMK's, and the GLIDE commit last ported. A port reads one diff instead of two codebases: `scripts/glide-since.sh <feature>` prints GLIDE's commits on that feature's files since that commit, with their `DEVLOG.md` lines. The ledger is also the list of what is left.

**How the commit was found.** No GLIDE4RMK commit or ADR names a GLIDE commit, so the column is derived: *Port* is the newest GLIDE4RMK commit that says it takes this feature from GLIDE (its message or its ADR), and *GLIDE commit* is the newest `glide-src` commit on GLIDE's files for the feature made before that port. A port may have read an older GLIDE, never a newer one. Where no port names the feature, the commit is `unknown` and the script prints the files' whole history.

**When you port.** Read `scripts/glide-since.sh <feature>`, port what matters, then set the row's GLIDE commit to `glide-src`'s newest commit on those files (`git -C ../glide-src log -1 --format=%h -- <files>`) and its Port to your commit's PR. A new feature gets a row; files are paths from each repository's root, space-separated in backticks, and a folder stands for everything in it.

| Feature | What | GLIDE files | GLIDE4RMK files | GLIDE commit | Port |
| --- | --- | --- | --- | --- | --- |
| `flows-store` | Flows store | `dev/ui/flowScreens.jsx` `dev/ui/flowModals.jsx` `dev/ui/flowActions.js` `dev/flows` `docs/specs/flows.md` `docs/specs/ui/flows.md` | `src/ui/flows` `src/operations/flows` `src/workbench/flows.ts` `flows` | 90596d6 | 2d0bb97 |
| `key-editor` | Key editor tabs and slots | `dev/ui/inspector.jsx` `dev/ui/inspectorTabs.jsx` `dev/ui/slotEditor.jsx` `dev/ui/keyDetails.jsx` `dev/ui/holdTapBuilders.jsx` `docs/specs/ui/key-editor.md` `dev/ui/keyActions.js` | `src/ui/keymap/KeyEditor.tsx` `src/ui/keymap/KeyBehavior.tsx` `src/ui/keymap/EditorPanel.tsx` `src/ui/keymap/pickCurrent.ts` `src/ui/keymap/useArrowKeys.ts` | c92e5a4 | feat/key-editor-follows-selection |
| `behavior-library` | Behavior library | `dev/ui/behaviorLists.jsx` `dev/ui/behaviorEditor.jsx` `dev/ui/behaviorUsage.jsx` `dev/ui/behaviorActions.js` `docs/specs/ui/behaviors.md` `dev/ui/builders.jsx` `dev/ui/builderInputs.jsx` `dev/ui/holdTapBuilders.jsx` | `src/ui/behaviors` | c92e5a4 | 3cb591c, feat/morse-editor-ux, feat/fork-editor-redesign, feat/one-behavior-picker, feat/swap-cards, #83, #84 |
| `macro-builder` | Macro builder | `dev/ui/macroEditor.jsx` | `src/ui/behaviors/editor/MacroSteps.tsx` `src/ui/behaviors/editor/MacroStepList.tsx` | 460db92 | c3f3348 |
| `add-ons` | Add-ons | `dev/core/boards/addons.js` `dev/ui/touchpadModal.jsx` `docs/specs/keyboards.md` `dev/boards/glove80.json` | `src/ui/properties/NotesKeeper.tsx` `src/model/boards` `src/ui/KeyboardCanvas.tsx` | a685f3d | #108 |
| `combo-focus` | Combos in Focus Mode | `dev/ui/comboOverlay.jsx` `dev/ui/keyCombos.jsx` `dev/ui/comboMenu.jsx` `dev/ui/inspector.jsx` `dev/core/zmk/combos.js` | `src/ui/keymap/ComboFocusCanvas.tsx` `src/ui/keymap/ComboEditor.tsx` `src/ui/keymap/ComboLayerPicker.tsx` `src/ui/keymap/useComboFocus.ts` `src/model/combos.ts` `src/ui/sidepanel/ComboCard.tsx` `src/operations/combos.ts` | c92e5a4 | #56, feat/rename-combo |
| `side-panel` | Side panel (layers) | `dev/ui/sidebar.jsx` `dev/ui/layerMenu.jsx` `dev/ui/layerActions.js` `docs/specs/ui/side-panel.md` | `src/ui/sidepanel` | c1ed713 | bf8f2aa |
| `top-bar` | Top bar | `dev/ui/topBar.jsx` `docs/specs/ui/top-bar.md` | `src/ui/TopBar.tsx` | bcd4f32 | e4d539a |
| `canvas` | Canvas, key faces, key menu | `dev/ui/canvas.jsx` `dev/ui/keyFaceHtml.js` `dev/ui/keyHover.jsx` `dev/ui/keyMenu.jsx` `docs/specs/ui/canvas.md` | `src/ui/KeyboardCanvas.tsx` `src/ui/canvas` `src/ui/keyface` `src/ui/keymap/KeymapCenter.tsx` | fe417c5 | fb10e88 |
| `layout-properties` | Layout properties; its lighting tabs are GLIDE4RMK's own (RGB Overview, Layer lights, Status lights, RGB Effects, RGB Studio; ADR 0068) | `dev/ui/layoutProperties.jsx` `dev/ui/firmwareOptions.jsx` `docs/specs/ui/layout-properties.md` | `src/ui/properties` | 922f4bb | 10dee31 |
| `key-lighting` | Key lighting (Friendly: Key light), the key editor's tab; GLIDE's lighting settings are Layout properties' five RGB tabs here (ADR 0068) | `dev/ui/lightingTab.jsx` `dev/ui/ledView.jsx` `dev/ui/colorChoice.jsx` `dev/ui/keyColors.js` `dev/ui/lightingSettings.jsx` `docs/specs/lighting.md` | `src/ui/lighting` `src/ui/keymap/lightView.ts` `src/ui/keymap/LayerLighting.tsx` `src/model/lighting` | 8ae7bab | 99107c5 |
| `themes-settings` | Themes and settings | `dev/core/themes.js` `dev/ui/themeEditor.jsx` `dev/ui/settingsPanel.jsx` `dev/ui/appearanceTab.jsx` | `src/ui/theme` `src/ui/SettingsPanel.tsx` `src/ui/preferences.ts` | f6de792 | 765427c |
| `guard` | Guard | `dev/ui/guard.jsx` `dev/core/capabilities/changeGuard.js` | `src/domain/guard.ts` `src/ui/guard` | fece887 | 1652c5a |
| `operations` | Operations | `dev/core/operations.js` | `src/operations/catalog.ts` | unknown | — |
| `board-geometry` | Glove80 and Go60 geometry | `dev/core/boards/boards.generated.js` `dev/boards` | `src/model/boards` `src/session/mock/glove80.ts` `src/session/offline/go60.ts` | a685f3d | #44 |
| `flow-mirror-halves` | Mirror halves Flow | `dev/flows/shared/mirror-halves.flows` | `flows/shared/mirror-halves.flows` `src/model/boards/key-groups.ts` | 0e41d34 | #36 |
| `wording` | Two voices, Friendly \| ZMK pill | `dev/core/zmk/terms.js` `dev/ui/hooks.js` | `src/ui/terms.ts` `src/ui/WordingPill.tsx` `src/architecture/wording.ts` | 8ae7bab | #57 |
| `key-details` | Key details (Show details…) | `dev/ui/keyDetails.jsx` `dev/core/zmk/keyReport.js` | `src/ui/keymap/KeyDetails.tsx` `src/ui/keymap/keyDetailsText.ts` `src/workbench/key-report.ts` `src/workbench/key-report-file.ts` | 49f3102 | #58 |
| `key-clipboard` | The Magic Clipboard: keys (groups keeping their shape), layers, combos and behaviors, with what they use; groups picked in the lists; the clipboard bar and the paste-target outline | `dev/core/integrity/clipboard.js` `dev/core/integrity/clipboardMulti.js` `dev/core/boards/keyGrid.js` `dev/ui/groupClip.js` `dev/ui/keyMenu.jsx` `dev/ui/layerMenu.jsx` `dev/ui/comboMenu.jsx` `docs/specs/magic-clipboard.md` | `src/model/clip.ts` `src/model/key-grid.ts` `src/operations/clipboard.ts` `src/operations/clip-behaviors.ts` `src/operations/paste-keys.ts` `src/model/clip-groups.ts` `src/operations/clip-layers.ts` `src/operations/paste-layers.ts` `src/operations/paste-combos.ts` `src/operations/clips.ts` `src/ui/keymap/useKeyClipboard.ts` `src/ui/clipboard/` | c92e5a4 | #62, #64, #65 |
| `crash-screen` | Crash screen: the error to copy, the layout to download | `dev/ui/crashScreen.jsx` | `src/ui/CrashScreen.tsx` `src/ui/crash-kept.ts` `src/workbench/save-file.ts` | 7b34297 | #128 |
| `check-layout` | Check my layout: unreachable layers, broken references, keys that send nothing, unused behaviors, saved-file check | `dev/core/checks/` | `src/workbench/layout-check.ts` `src/workbench/layout-check-keys.ts` `src/workbench/layout-check-types.ts` `src/workbench/layout-check-saved.ts` `src/ui/check` `src/ui/terms-check.ts` | unknown | feat/check-my-layout |

## Not ported yet

What RMK allows for each; the order to build them is `docs/todo.md`, "GLIDE parity".

| Feature | GLIDE files | What RMK allows | Todo |
| --- | --- | --- | --- |
| "What do you want to do?", how-to videos | `dev/ui/quickTips.js` `dev/ui/tipSearch.js` | All of it: tips are data, Flows are searchable | 24 |
| Layer, combo and behavior details | `dev/ui/layerMenu.jsx` `dev/ui/comboMenu.jsx` | All of it (GLIDE has details on keys only) | 25 |
| GLIDE Flows | `dev/flows/shared/` | Most, as operations. Not: what needs a compiled setting (mouse layer scaling), Unicode that needs the host's input method | 26, 27 |
| Paste style, another board's keys | `dev/ui/groupClip.js` `dev/core/integrity/clipboardMulti.js` | With RMK's fixed slots and layer count: copies take free slots | 28, 29 |
| Key colours, labels, icons | `dev/ui/appearanceTab.jsx` `dev/ui/iconPicker.jsx` | Only beside the keys: the keyboard and its layout file keep none of it | 30 |
| Printing and pictures | `dev/ui/printSheet.jsx` `dev/core/print/` | All of it: the canvas is drawn from data | 32 |
| Board conversion with your own mapping | `dev/ui/convertBoard.jsx` `dev/ui/boardMapping.jsx` | Partly there: Convert to Go60 | 33 |
| Theme editor | `dev/ui/themeEditor.jsx` | All of it: themes are data (ADR 0014) | 34 |
| A layout's language | `dev/core/locale/` | All of it: key faces already follow a language | 35 |
| GitHub import | `dev/ui/githubImport.jsx` | Layout files only; RMK's `keyboard.toml` has no includes to follow | 36 |
| Code dock | `dev/ui/codeDock.jsx` | Read-only: the layout file. Editing would be the file read back through Guard on every change | 37 |
| Other-layout conversion | `dev/ui/convertOther.jsx` `dev/core/convert/` | A parser per format | 38 |
| Feature catalog and `offer()` | `dev/core/policy/offer.js` | Capabilities are the RMK half of it | 14 |
| ZMK Studio | `dev/ui/studio*.jsx` | Not ported: GLIDE4RMK's session talks to RMK directly | — |
| Custom ZMK code, DTS behaviors | `dev/ui/customAction.jsx` | Impossible: RMK has no devicetree | — |

# Behaviors

## Purpose

The behaviors RMK keeps in numbered slots (macros, tap patterns, forks, tap-hold profiles) with names beside them, where each is used, and one editor for each (ADR 0020). Most people never need it: a key's hold or double tap is set in the key editor.

## Diagram

```
Side panel                                  All your behaviors (a section)
+--------------------------------------+    +-----------------------------------------------+
| BEHAVIOR LIBRARY   2 not used      > |    | [Everything | Not used | In use]  search  pill |
+--------------------------------------+    | Kind ▾   Sort by usage                        |
| hint for newcomers                   |    | ▸ Macro    Email sig      3×        ⋮         |
| [ All your behaviors   2 not used ]  |    | ▸ Tap pat. Shift dance    not used  ⋮         |
| [Macros][Tap patterns][Forks][…]     |    | [Select all not used (2)] [Delete 2 not used] |
| [ + Create ]  [ Paste ]  search      |    +-----------------------------------------------+
| row: name   3×   ⋮                   |
+--------------------------------------+    Editor window: name, description, the kind's
                                            fields, one picker (BehaviorPicker),
                                            Add to the draft (or Apply to the keyboard)/Cancel
```

## Parts

| Part | Files |
|---|---|
| Library in the side panel: entry row, kind tabs, Create, Paste, search, rows | `src/ui/behaviors/BehaviorLibrary.tsx`, `BehaviorRows.tsx`, `BehaviorRow.tsx` |
| All your behaviors: filters, search, kinds, sort, rows that open to their uses, select and delete the unused, Copy and Paste | `src/ui/behaviors/AllBehaviors.tsx`, `AllBehaviorsRow.tsx`, `all-behaviors.ts` |
| A kind's list (Profiles with the default profile's row) | `src/ui/behaviors/KindList.tsx`, `profile-default` |
| The editor shell and each kind's editor; one picker | `src/ui/behaviors/editor/` (`BehaviorPicker.tsx`, `MacroEditor.tsx`, `MorseEditor.tsx`, `ForkEditor.tsx`, `ProfileEditor.tsx`, `HoldTriggerKeys.tsx`) |
| Rows built from the usage report | `src/workbench/behavior-rows.ts` (which rows, how used, what they store; `behaviorRowsInputOf` for callers without a screen), worded by `src/ui/behaviors/library.ts` |
| Behavior details window (Friendly, RMK, JSON) | `src/ui/details/RowDetails.tsx` (`BehaviorDetails`, `behavior-details`), `src/workbench/row-reports.ts`, `row-reports-file.ts` |
| Names and descriptions kept per keyboard | `src/ui/behaviors/LabelKeeper.tsx`, `src/model/behavior-labels.ts` |

## States

- **Used, not used, used only by unused ones**, from one answer (`slotUses`, ADR 0053), so a row's count and its verdict agree.
- **Hovering a row** lights the keys that use it on the layer shown.
- **A kind the firmware lacks** has no tab or section.

## Actions and messages

- Filters: "Everything", "Not used", "In use". Usage words from `src/ui/terms.ts`: "{count}×", "not used", "only unused use it" (RMK) / "used only by unused ones" (Friendly), "Select all not used ({count})", "Delete {count} not used".
- Row menus in the Behavior Library, each kind's list and All your behaviors offer "Show details…", opening the read-only Friendly, RMK and JSON details window for that macro, tap pattern, fork or profile.
- Every edit is an operation (`add_behavior`, `update_behavior`, `rename_behavior`, `delete_behavior`, `delete_unused_behaviors`, `paste_behaviors`): one Undo step, judged by Guard. Deleting what is still used asks first, with Guard's label and Show me.

## What adapts

The kinds come from the capabilities `behaviors.macros`, `.morse`, `.forks`, `.profiles`; hold-trigger keys from `behaviors.profiles.holdTriggers` (without it the card says this firmware has none); the words from the voice (Morse / Tap patterns, Forks / Conditional keys, Profiles / Tap timing).

## Tests

`src/ui/behaviors/AllBehaviors.test.tsx`, `BehaviorLibrary.test.tsx`, `BehaviorRows.test.tsx`, `KindList.click.test.tsx`, `usage.click.test.tsx`, `library.test.ts`, `all-behaviors.test.ts`, `hoveredBehavior.test.ts`; `src/ui/details/RowDetails.test.tsx`, `RowDetails.click.test.tsx`; `src/ui/behaviors/editor/editors.test.tsx` and the editors' `*.click.test.tsx`.

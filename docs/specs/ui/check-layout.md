# Check my layout

## Purpose

One list of everything that looks wrong in what you want (`state.want`) — broken references (Guard's rules), unreachable layers, keys that send nothing, combo problems, unused or non-firing behaviors, and saved-file round-trip issues (`src/config/saved-check.ts`) — each with a one-click jump to the layer, key, encoder, combo, or behavior editor.

## Diagram

```
Top bar, right:  [⚙]  [🛡 Check layout (4)]  [📦 Flows]

Check my layout window
+---------------------------------------------------------------+
| 🛡 Check my layout                         [Friendly | RMK] × |
| (1 error) (2 warnings) (1 cleanup)                            |
| [All (4)] [Errors (1)] [Warnings (2)] [Cleanup (1)]           |
+---------------------------------------------------------------+
| BROKEN REFERENCES                                           1 |
|  ⚠ Base · Left hand · row 1, col 1 points at missing Layer 9  |
|                                                  [Go to key ›]|
| UNREACHABLE LAYERS                                          1 |
|  ⚠ Upper cannot be reached                                    |
|                                                [Go to layer ›]|
| KEYS THAT SEND NOTHING                                      1 |
|  ⚠ Base · Left hand · row 1, col 1 is transparent on Base     |
|                                                  [Go to key ›]|
| UNUSED & INACTIVE BEHAVIORS                                 1 |
|  • Morse 0 is not used                                        |
|                                                 [Edit morse ›]|
+---------------------------------------------------------------+
| [Check file save]                                     [Close] |
+---------------------------------------------------------------+
```

## Parts

| Part | Files |
|---|---|
| Pure check engine: graph, usage, keys, combos, behaviors, file integrity | `src/workbench/layout-check.ts`, `layout-check-keys.ts`, `layout-check-types.ts` |
| Saved-file round-trip check (`config/saved-check.ts`) | `src/workbench/layout-check-saved.ts` |
| Window open state (resets on workbench end, ADR 0024) | `src/ui/check/store.ts` |
| Two-voice wording and physical key / behavior naming | `src/ui/check/format.ts`, `src/ui/terms-check.ts` |
| Modal window, severity filter, grouped list, one-click navigation | `src/ui/check/CheckLayoutWindow.tsx` |
| Top bar button with live severity icon and finding count | `src/ui/TopBar.tsx` |

## States

- **Clean layout:** top bar button shows a green shield with no badge; the window shows "Everything looks good: no problems found."
- **Findings present:** top bar button shows a count badge coloured by highest severity (danger for errors, warn for warnings, mute for cleanup). When findings span more than one severity, a filter strip switches between All, Errors (Friendly: Broken), Warnings, and Cleanup.
- **File check:** on boards with layout file formats and complete reads, "Check file save" (Friendly: "Check saved file") renders the layout in the board's main format and runs `checkSaved` (`src/config/saved-check.ts`), reporting either a clean read-back line or a `file` finding with the differences.
- **Navigation:** clicking a finding's action switches to `keymap` and selects the affected layer, key, encoder, or combo (Focus Mode), or opens the behavior editor on the affected slot, and closes the window.

## What adapts

- Matrix holes absent from `bundle.model.keys` are skipped when checking keys.
- "Check file save" appears only when the board has registered document tools and no incomplete reads.
- Every category heading, finding sentence, behavior kind, and jump label follows the active voice (`Friendly` | `RMK`) via `WordingPill` and `src/ui/terms-check.ts`.

## Tests

`src/workbench/layout-check.test.ts`, `src/ui/check/CheckLayoutWindow.test.tsx`, `src/ui/check/CheckLayoutWindow.click.test.tsx`, `src/ui/wording-screens.test.tsx`.

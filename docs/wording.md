# Wording on every screen

Where each screen stands with the two voices of the app's words (`src/ui/terms.ts`, ADR 0006 and 0040), and where the RMK voice could show more, as GLIDE's ZMK voice shows DTS. Screens are listed as `ui/areas.ts` and the top bar open them. A screen moves its words into the table when it is next worked on; the guard (`src/architecture/wording.ts`) keeps a word the table already holds from being written into any screen.

**Uses** — every app word comes from `useTerms`. **Partly** — the table's words come from it, but the screen has headings or sentences of its own that name a part and are not terms yet. **Plain** — no word of the screen names one of the app's parts in a way the voices would say differently; nothing to move.

## Screens

| Screen | Files | Voice | Not in the table yet | The RMK voice could show |
| --- | --- | --- | --- | --- |
| Top bar | `ui/TopBar.tsx` | Uses | — | — |
| Side panel (layers, combos) | `ui/sidepanel/` | Partly (Copy, Paste, the pick bar, Rename and the combo menu use it; Delete stays a plain word, as it is also a key's name) | "Layers" heading, combo card words ("Trigger keys") | a combo's `[[combo]]` fragment from the layout file |
| Keymap: canvas, key menu, hover card, Key details | `ui/keymap/KeymapCenter.tsx`, `KeyHoverCard.tsx`, `KeyDetails.tsx` | Partly (hover card, Key details, the clipboard bar and the menu's Copy and Paste use it) | menu items (Same as layer below, Clear key, Show details) | the hover card could show the key's layout-file token, as Key details' RMK view does |
| Key editor | `ui/keymap/KeyEditor.tsx`, `ActionEditor.tsx`, `SlotPicker.tsx`, `SlotList.tsx`, `KeyBehavior.tsx` | Uses (tabs, behavior line, timing, Switch Layer's ways to switch: RMK's names such as Momentary (MO) in the technical voice, GLIDE's in the friendly one) | slot names in the slot list (the terms `slot.*` exist) | the binding in layout-file text under the slots; RMK's action names (`MT`, `LT`, `TH`, `TD`) beside each behavior |
| Key picker | `ui/keymap/PickKey.tsx`, `pickKey.ts`, `pickCurrent.ts` (no words: which tab and tile show the key), its tabs in `ActionEditor.tsx` | Uses (Device and System groups, kind names, every tab: `pick.*`) | — (the other group names are the same in both voices) | each tile's keycode (`KC_BSPC`) as a hint |
| Tap timing panel | `ui/keymap/TimingPanel.tsx`, `ProfileSelect.tsx` | Uses | — | the profile's layout-file keys (`hold_timeout`, `gap_timeout`) |
| Key Lighting tab | `ui/keymap/KeyLightFields.tsx`, `LayerLighting.tsx`, `LightsButton.tsx` | Partly | light kinds (Off, Color, Layer below, Status light), Custom timing words | LED index; effect ids and HSV wire values |
| Behavior Library and All your behaviors | `ui/behaviors/` (how each is used: terms `usage.*`, the badge, "N not used", Select all, Delete, Used by; ADR 0053) | Uses | the filters (Everything, Not used, In use: "In use" is also a status light's word), the search placeholder, Description | the slot number and kind as Rynk names it (`Morse 3`) is already the RMK voice |
| Behavior editors (macro, tap pattern, fork, profile) | `ui/behaviors/editor/` (one picker for all of them: `BehaviorPicker.tsx`, ADR 0049; a pattern's action as a key face: `ActionCap.tsx`; a profile's keys that make a hold, `HoldTriggerKeys.tsx`, terms `holdKeys.*`; the fork's sentence, `ForkSentence.tsx`, terms `fork.whenPress` … `fork.more`) | Uses | macro step words (Tap, Press, Release, Text, Wait) | a Visual \| layout file switch in the header, as GLIDE's Visual \| DTS |
| Combos (Advanced) | `ui/advanced/CombosTab.tsx` | Partly | "Trigger keys", "Output", "Layers and combos" | the combo's `[[combo]]` fragment |
| Transforms (Quick changes) | `ui/advanced/TransformsTab.tsx` | Partly | each transform's name and description | the operation's name (`swap_keys`) and its inputs, as Flows call it |
| Profiles | the kind's list, `ui/behaviors/KindList.tsx`, with the default profile's row (term `profile.default`); its keys open in `ui/behaviors/editor/BoardDefaultEditor.tsx` (ADR 0052) | Uses | "None created yet", "Create" | the profile's layout-file keys |
| Device | `ui/device/` | Partly (the capabilities card's facts and chips, Preferred output, Auto-switch transport, the Bluetooth card's actions and peripherals: `device.*`, `ble.*`) | the other cards' headings and fields (Firmware update, Session diagnostics, Matrix tester, Split link latency, Danger zone); Connection's "BLE" row, whose friendly word, Bluetooth, is written as a plain word in four other places (transport names, status light kinds, rule conditions) that would move with it; a profile's state (Advertising, Inactive) is the firmware's value, which the guard cannot tell from a word | the capability record's field names (`max_combos`, `num_ble_profiles`) next to each fact |
| Live view | `ui/live/` | Uses | "Layer stack" | the active-layer bitmask and modifier byte as Rynk reports them |
| Layout properties → Details | `ui/properties/DetailsSection.tsx`, `KeyGroupsSection.tsx` | Uses | — ("Halves", "Layers", the key group names and the headings read the same in both voices) | the capability record's field names |
| Layout properties → Firmware options, Add-ons | `ui/properties/FirmwareOptions.tsx`, `AddOnsSection.tsx`, `NotesKeeper.tsx` | Plain | — | each option's key in the layout file |
| Layout properties → RGB Lighting, Effects | `ui/properties/LightingSection.tsx`, `EffectsSection.tsx`, `EffectGallery.tsx`, `LayerLightingSettings.tsx` | Partly (Revert: `lighting.revert`, as in the lighting panels) | "Lighting output", "Effect", "Over it" | effect ids, palette ids, scene counts as the firmware gives them |
| Lighting rules (Advanced) | `ui/lighting/ConditionalRulesPanel.tsx` and its parts in `ui/lighting/rules/`, `FirmwareRulesPanel.tsx`, `StatusSetupsInFlows.tsx` | Partly (cell, Bluetooth profile, setups, "not sent" and Revert while the rules are in the draft) | condition names (Layer condition, Connection) | the rule's predicate as encoded (`ble_state`, `led_id`) — the cell already says LED |
| Review & send | `ui/draft/ReviewWindow.tsx` | Partly | "Keys on …", "Lock and battery lights", "Keyboard settings" | the planned writes, item by item (`set_keymap` row 3), as `planSync` makes them |
| Connection chip | `ui/draft/ConnectionChip.tsx` | Uses | the two mode sentences | the transport (`webhid`, `ble`) |
| Crash screen | `ui/CrashScreen.tsx` | Uses (`crash.*`; "Copied" stays a plain word, as in Diagnostics and Flows; the saved voice, as a crash ends the pill's choice with the workbench) | — | — (the text to copy is already the error's own) |
| Flows | `ui/flows/` | Plain | — | the operations a Flow returned, by name, before they run |
| Settings | `ui/SettingsPanel.tsx` | Uses | — | — |
| Open, Save, connect screen, transfer report | `ui/FileMenus.tsx`, `ConnectScreen.tsx`, `TransferReport.tsx`, `transfer-actions.ts` | Plain (Open's question and its failure, New … layout and the files that open, named from the registry, use terms) | — | the format's own name (MoErgo TOML, Layout Editor JSON) is already shown |
| Guard and messages | `ui/guard/`, `ui/messages/` | Plain | messages that name a part pass its name in | — |

## Next

- Move the "Not in the table yet" words in as each screen is worked on; start with the key editor's slot names and the macro step words, which are what GLIDE's table holds first. A word that is also a plain word elsewhere (Tap, Hold, Pause, Release, Lighting) gets a technical text of its own (Tap action), or every other use of the word would have to ask for the term too.
- The RMK voice's extra column needs one shared piece: a key's action, a combo or a behavior as the layout file writes it. Key details has it for keys (`workbench/key-report-file.ts`, ADR 0041); the key editor and the combo card can show the same text.

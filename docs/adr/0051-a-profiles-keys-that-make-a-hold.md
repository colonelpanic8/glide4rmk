# 0051. A profile's keys that make a hold

**Status:** Accepted

## Context

RMK keeps one table of positional hold triggers for every tap-hold profile together: each entry a profile and a key, a fixed number of entries in all (`morseHoldTriggerPositionCapacity`; the Glove80's RMK build keeps 32, its hands have 40 keys each). A profile with none follows the board default (profile 255); a board default with none lets every key. Only the old Profiles section edited them, with its own Save that wrote the table straight to the keyboard in Live (`io.setMorseHoldTriggerPositions`), apart from the profile's timing and outside Guard's judgement of a commit.

## Decision

- **A card in the profile editor**, GLIDE's hold-tap builder's "Which keys can make it a hold": the whole keyboard fills the pane, each key showing what it does on the default layer, the chosen keys lit; a click toggles one (`ui/behaviors/editor/HoldTriggerKeys.tsx`). A firmware without the table has the card, which says so; whether it has one is a capability (`behaviors.profiles.holdTriggers`, its slots the table's entries).
- **Applied with the timing, as one operation:** `update_behavior` and `add_behavior` take `holdTriggers` for a profile (left out keeps them), so Apply is one commit, one Undo step, judged by Guard, through the draft in Draft and Send's path in Live. `set_hold_triggers` sets a profile's by its name, or the board default's, for the Profiles section and Flows. Both check that the keys fit what the other profiles leave of the table (`model/hold-triggers.ts`).
- **No direct write:** `io.setMorseHoldTriggerPositions` and its pending field are gone; the table reaches the keyboard only through the write path (`docs/specs/sync.md`).
- **The other hand in one click,** where the board's profile knows the hands (its key groups, ADR 0027, ADR 0037): when every key that uses the profile is on one hand, one button picks the other hand; otherwise one for each hand. A hand here is its letters and its thumbs, the keys you type with, so it fits the table where a whole hand would not.

## Alternatives

- Keep the old Profiles section's panel with its own Save, written straight to the keyboard (the state before).

## Consequences

- Nothing names a board: the hands come from the profile's key groups, and a board without them shows no hand buttons.
- A paste of a profile (ADR 0043) still leaves its keys behind; that is unchanged.

## Kept true by

`src/model/hold-triggers.test.ts`, `src/ui/behaviors/editor/ProfileEditor.click.test.tsx`

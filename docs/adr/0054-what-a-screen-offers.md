# 0054. What a screen offers: capabilities, then `offer()`

**Status:** Accepted.

## Context

ADR 0002 made each keyboard function a capability and deferred `offer()` until something beyond the firmware decided what a screen shows. That has happened: the Magic layer's status setups need lighting rules from the firmware and a Magic layer from the board's profile; the split link's latency needs a split, Bluetooth and a keyboard on the other end, not a file. Screens also still read raw firmware fields (`is_split`, `max_combos`, `max_combo_keys` …) to decide what to show (`src/architecture/probing.baseline.json`). More boards are coming, many without RGB, Bluetooth, pointing, a split or encoders; each of those checks is a place where such a board can show an empty table or a lighting section.

## Decision

- **Every firmware fact a screen uses is a capability.** Besides the lighting, pointing, behavior and Bluetooth ones: `combos` (slots, and `perSlot`: keys one combo holds), `split` (slots: the peripheral halves), `storage`, `transfer.bulk`; `behaviors.morse` carries `perSlot` (patterns per entry). A capability is absent when the firmware lacks it, so a screen that asks for it shows nothing rather than an empty row.
- **Three layers decide an offer:** the firmware (capabilities), the board (facts from its profile, `offerFactsOf` in `model/boards/`, passed in as flags so `capabilities/` stays self-contained), and the session (connected, or a file). `OFFERS` (`capabilities/offer.ts`) lists everything a screen offers that needs more than one capability or more than the firmware, each with what it needs. A screen asks `useOffer(id)`.
- **A no names what is missing**, the first of: the connection, a capability, a board fact. The screen hides the part, or greys the control and words the reason itself (`ui/terms.ts`); `capabilities/` holds no words.
- **One capability is not an offer.** Where a single capability decides, the screen asks `useCapability` directly; `OFFERS` is for conditions that combine.

## Alternatives

- Each screen combines capabilities and profile fields itself (the state before): every new board is a new chance for a screen to forget one, and a reason is worded differently each time.
- Board facts as capabilities: a profile would then decide what the firmware does; a profile adds facts, the firmware says what it has.

## Consequences

- A new board without a surface opens every screen without that part, from its capabilities alone; its profile adds facts, never conditions.
- A new condition (a board preset, a section that needs a connection) is one entry in `OFFERS` with its test, not an `if` in a screen.
- The probing guard (`src/architecture/probing.ts`) keeps raw firmware fields out of `ui/`; its baseline only shrinks.

## Kept true by

`src/capabilities/offer.test.ts`, `src/capabilities/capabilities.test.ts`, `src/architecture/probing.test.ts`, `src/ui/device/DeviceMode.test.tsx`

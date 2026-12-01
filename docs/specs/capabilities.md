# Capabilities

What a connected keyboard (or a file) can do, decided once at connect, so screens ask one place and never probe the firmware. Decisions: ADR 0002, 0037, 0054.

## What it promises

- **A capability is a record** (`src/capabilities/types.ts`, `Capability`): its id, its slots when it is a table, the bytes they share (macros, effect programs), its reach (`device`: live over the link; `build`: only by rebuilding the firmware) and whether it is read-only. A table capability always knows its slot count.
- **Resolved once, from plain facts.** `firmwareFactsOf` turns the connect-time reads into facts; `resolveCapabilities` turns facts into the set (`src/capabilities/resolve.ts`). The layer imports nothing outside itself, so it runs without the wire package, a session or a screen.
- **The ids today:** lighting (`lighting.state`, `.scenes`, `.rules` with `.rules.connection`, `.rules.indicators`, `.rules.device`, `.compiled`, `.extension`, `.output`, `.overlay`, `.program`), `pointing`, `keys.doubleTap`, the Behavior Library's kinds (`behaviors.macros`, `.morse`, `.forks`, `.profiles`, `.profiles.holdTriggers`) `bluetooth` (its slots the host profiles; `bleProfilesOf`), `combos` (slots, and `perSlot`: keys per combo), `split` (slots: the peripheral halves), `storage` and `transfer.bulk`. `perSlot` says what one slot holds where that is limited (a combo's keys, a morse entry's patterns).
- **Screens ask by id:** `useCapability(id)` and `useCapabilities()` (`src/ui/use-capabilities.ts`). They never test a connect-time field for null or read a firmware feature field of `caps` (`is_split`, `max_combos` …); geometry (`num_layers`, `num_rows`, `num_cols`, `num_encoders`) stays allowed.
- **What a screen offers** when it needs more than one capability, a fact of the board or a connection is an offer (ADR 0054): `OFFERS` and `offer(id, context)` in `src/capabilities/offer.ts`, asked with `useOffer(id)`. The board's part comes from its profile as flags (`offerFactsOf`, `src/model/boards/profile.ts`). A no names the first thing missing (the connection, a capability, a board fact); the screen words it.
- **A board's facts are not capabilities.** What a board is (geometry, LEDs, key groups, add-ons, the Magic layer) is its profile in `src/model/boards/`; what its firmware does is a capability. Nothing else names a board.
- **New ids come with their first user.**

## Files

`src/capabilities/types.ts`, `resolve.ts`, `offer.ts`, `lighting-features.ts`, `index.ts`; `src/ui/use-capabilities.ts`; the guard `src/architecture/probing.ts`.

## Tests

`src/capabilities/capabilities.test.ts`, `offer.test.ts`; `src/ui/device/DeviceMode.test.tsx`; `src/architecture/probing.test.ts` with `probing.baseline.json` (may only shrink); `src/architecture/board-facts.test.ts`; `src/workbench/io-features.test.ts`.

## Known limits

- Some raw firmware field reads remain on the probing baseline until their screens ask capabilities (todo 14).
- Capabilities come from the connect-time snapshot; a surface the reducer could clear on purpose would need a live capability of its own.
- No contract tests are shared by the simulated and the real session (todo 16).

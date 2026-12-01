# 0040. The app's words on every screen, and a Friendly | RMK pill

**Status:** Accepted

**History:** Accepted. Extends ADR 0006. Which voice is the default is still open.

## Context

ADR 0006 put the app's own words in one table (`ui/terms.ts`) in two voices and moved them in screen by screen. Nothing stopped a screen from writing a word the table holds: the Details tab, the device screen, the review window and the key picker still spelled Combos, Forks, Morse, Draft and Live themselves, so the friendly voice changed some places and not others. The Behavior Library kept a second small table of its own for "Macro 3", "Tap pattern 3". And the only way to change the voice was Settings, which GLIDE also has, but GLIDE adds a Friendly | ZMK pill on its editors to look at one screen the other way without changing what you saved.

## Decision

- **A guard.** `src/architecture/wording.ts` reads every production file in `src/ui` (the table and tests aside) and fails on a string literal or JSX text whose whole text is a term's, in either voice. Literals that are never shown are left alone: compared, a `case`, a type, an import, a property name or index, and props that are never text (`key`, `id`, `className`, `data-…`). It has no baseline: what it found was fixed.
- **A homonym is a term of its own.** A word that matches a term but means something else gets its own id: Bluetooth "Profiles" (`ble.profiles`, `ble.profile`) are not tap-timing profiles; the key picker's "Keys" tab (`pick.keys`) and its "Device" group (`keys.device`) are not the Keymap section or the Device area. A word that reads the same in both voices joins the table only when it names one of the app's parts (Draft, Live, Combos); plain words (Layers, System, Lighting) stay where they are.
- **The voice has two layers, as GLIDE's Terminology does.** Settings → Terminology saves the default (`rynk:wording`, unchanged). A Friendly | RMK pill (`ui/WordingPill.tsx`) changes the voice for every screen at once while this keyboard or file is open, and saves nothing; closing the workbench or saving a default in Settings ends it. It is a workbench store (`createWorkbenchStore`), so tests start from the default too. Settings shows the saved default, never a pill's choice. The pill is in the behavior editors' header and on All your behaviors, where both voices are most useful side by side; a new screen with many terms adds it in its header.
- **The technical voice is named RMK** in Settings and on the pill, as GLIDE names its own ZMK.
- **Screens are checked in both voices.** `src/test/voices.ts` gives `VOICES` and `speak(voice)`; `every-screen.test.tsx` draws every section on every simulated board in each, and a screen that moves its words into the table gets a test that draws it in both.

## Alternatives

- Move words in only as screens are touched, with nothing to stop a new one: the friendly voice changed some places and not others.

## Consequences

- A label written into a screen that the table already holds fails the build, and the message names the term to ask for.
- A term inside a longer sentence ("3 Morse slots free") is not found; such a sentence becomes a term of its own when its screen is worked on (`docs/wording.md` lists what is left).
- A few technical labels changed to the table's: Settings' keyboard section and Live's lock panel say Device; Bluetooth's are BLE profiles; a lighting rule's cell is an LED; the review window says Morse, not "Morse (tap patterns)"; Profiles' fields use the timing terms the profile editor already used.
- Whether new people start in Friendly or RMK is still open (ADR 0006); the pill makes either default cheap to live with.

## Kept true by

`src/architecture/wording.test.ts`, `src/ui/wording-screens.test.tsx`

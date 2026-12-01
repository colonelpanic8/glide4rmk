# 0044. A paste is checked whole

**Status:** Accepted

## Context

Clipboard text is not trusted: another app, a note or a hand edit may have changed it. Pasted key actions were checked whole (`isKeyAction`), but pasted behaviors (`paste_keys`, ADR 0043; `paste_behaviors`, ADR 0042) were checked only for their outline, so a tap pattern with an unknown key, a macro with a delay past its range or a profile with a mode the firmware does not have could reach the layout and the keyboard. GLIDE4RMK Guard (ADR 0011) judges references, not shapes. It stopped a key naming a missing layer, macro or tap pattern, but left tap-hold profiles out because an empty profile slot has no settled meaning; that let a key name profile 40 on a keyboard with 16 profile slots.

## Decision

- **Behaviors are checked whole on paste**, as keys are: `isMacroOps`, `isMorse`, `isMorseProfile` and `isFork` (`model/key-action-shape.ts`) check every part and range (u16 timings and delays, patterns from 1, known profile fields and modes, every action as `isKeyAction` does). `behaviorFits` (`model/clip.ts`) uses them for both pastes; one part that does not fit refuses the whole paste.
- **Guard stops a profile past the keyboard's slots.** The reference graph learns how many profile slots there are (`profileCount`); a reference at or past it is a broken reference. An empty slot within the table is still left alone, and where the count is not known nothing changes.

## Alternatives

- Check only the outline of pasted behaviors (the state before): an unknown key or a delay past its range reached the keyboard.

## Consequences

- A paste either fits whole or changes nothing, in Draft and in Live (`ui/guard/paste-safety.test.ts`, with Guard as the app wires it); every behavior of TailorKey is still accepted.
- The Guard change covers every path, not only pastes: a key edit, a Flow or an import that would add such a reference is stopped too.

## Kept true by

`src/model/key-action-shape.test.ts`, `src/ui/guard/paste-safety.test.ts`

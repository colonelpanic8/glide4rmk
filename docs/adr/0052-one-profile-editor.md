# 0052. One profile editor

**Status:** Accepted

## Context

A tap-hold profile had two editors: the editor shell's (ADR 0020), opened from the library, and the Profiles section's own form (`ui/ProfilesMode.tsx`) with its own list of timing fields, its own rule between unilateral tap and opposite-hand hold, its own name checks and its own hold-trigger panel. The fields were listed three times (that form, `TimingFields`, `set_timing_profile`), and two of them (quick tap, opposite-hand hold) were missing from the shell, so a profile could only be fully edited in the old form. A tap-hold's profile was picked by two pickers, and the profile a tap-hold without one follows had three names ("Board default", "Keyboard default", "Keyboard default timing").

## Decision

- **The Profiles section is the profiles' list,** as every behavior kind's section is (`KindList`): Create, the rows, each opening the profile in the editor shell. The old form, its hold-trigger panel and `ui/profiles.ts` are gone.
- **The default profile has a row of its own** at the top when the keyboard keeps hold-trigger keys; it opens the editor shell on its keys alone (`BoardDefaultEditor`), its name fixed. Its timing is the keyboard's, in Layout properties.
- **A timing's fields are named once** in `model/morse-timing.ts` (the millisecond fields, the switches, the modes, and the rule that unilateral tap and opposite-hand hold exclude each other); `TimingFields`, `set_timing_profile` and the summaries read them. A profile's name is checked by one rule, `profileNameProblem` (`operations/behavior-slots.ts`), for the editor and the operations.
- **One profile picker,** `ProfileSelect`, in the key editor's timing panel and the tap-hold editor, and **one name** for the default, the term `profile.default`: Default profile (RMK), Keyboard default (friendly).

## Alternatives

- Two editors (the state before): the timing fields listed three times, two of them missing from one.

## Consequences

- Every timing field is editable wherever a timing is: a tap pattern's own timing gains quick tap and opposite-hand hold too.
- The behavior editor's store ends with the workbench (ADR 0024), as the other screen stores do.

## Kept true by

`src/ui/behaviors/KindList.click.test.tsx`, `src/ui/behaviors/editor/ProfileEditor.click.test.tsx`

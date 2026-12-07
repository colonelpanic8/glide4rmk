# 0057. Key groups the person marks are kept in the layout

**Status:** Accepted

**History:** Accepted. Builds on ADR 0027 (a board's key groups are registry data), ADR 0028 (add-on modules kept in the layout) and ADR 0020 (what a layout keeps beside the keys).

## Context

A Flow that works on the letters, the home row or the thumbs (`needs_keys`) runs only where the board's profile has key groups: the Glove80 and the Go60. More RMK boards are coming, most of them unknown to the registry, and on each the Flows that need groups were refused with "Needs a keyboard that GLIDE4RMK knows…". Writing a profile for every board is not something a person can do from the app.

## Decision

- **The person marks the groups on a board whose profile has none** (Layout properties → Details → Key groups, `ui/properties/KeyGroupsSection.tsx`): select keys on the keymap, mark them as a group; Clear takes the group off. A board whose profile has groups shows nothing there, and its profile's groups win in a Flow whatever a file marks.
- **A mark names matrix places only** (`model/boards/marked-groups.ts`). The hand and finger a Flow reads follow from where each key sits: left of the board's middle is the left hand; fingers are counted from each hand's outer edge (a row of six: an outer pinky column, pinky, ring, middle, two index columns; a shorter row keeps its index fingers; the home row one finger a key), rows by height, top first.
- **They are a layout note, kept where the modules are.** `state.keyGroups`, a field of `LayoutNotes` (labels, modules, key groups): one Undo step, nothing written to the keyboard (`io.setKeyGroups`). A file keeps them as `key_groups = "letters:0.0 0.1;thumbs:3.2"`: in MoErgo JSON's `layout_parameters` (string values, as MoErgo's schema allows), in TOML as a comment line before the first table (`config/file-notes.ts`, shared with `hardware_modules`). A file brings them when it opens or is imported (not when converted to another board); a connected keyboard's are kept in this browser by serial (`NotesKeeper`).
- **Flows read them through `flowBoard`** (`workbench/flows.ts`): the profile's groups, else the marked ones, else none. A Flow refused for missing groups says which and where to mark them.

## Alternatives

- Keep marks only in the browser: a layout file passed to someone else, or opened on another computer, would lose them.
- Let the person set hand and finger per key: more to do for every key, where the board's own geometry already says it for the boards that come.

## Consequences

- A board with an unusual shape (a single unsplit block whose hands overlap the middle) gets fingers that may be off; a profile in `model/boards/profiles/` is still the way to give it exact groups.

## Kept true by

`src/model/boards/marked-groups.test.ts`, `src/config/key-groups.test.ts`, `src/workbench/marked-groups.test.ts`, `src/ui/properties/KeyGroupsSection.click.test.tsx`

# 0066. ZMK's other names for a key are read as a name the converter knows

**Status:** Accepted

## Context

ZMK's `keys.h` gives many keys several names: `PERIOD` is `DOT`, `NUM_1` is `N1`, `LPRN` is `LPAR` (shifted 9), `C_PLAY_PAUSE` is `C_PP`, `LEFT_WIN` is `LGUI`. MoErgo's Layout Editor and GLIDE take any of them. The MoErgo converter (`moergo-config`, `zmk_keycode_to_via` in `crates/moergo-config/src/moergo/mod.rs`) reads one or two names per key, and anything else falls through to RMK's own key names. It refuses 358 of ZMK's 644 names, and a single one refuses the whole file: "unknown keycode 'PERIOD'". A Go60 layout with Win+. (`LG(PERIOD)`) would not open.

## Decision

- **Before the converter reads a file, `config/` renames each such key to a name the converter reads as the same key** (`withKnownKeyNames`, `config/zmk-key-aliases.ts`, in `parseDocument` and on the template `renderDocument` saves against). It renames keys wherever a MoErgo file binds one: the layers, combos, macros, tap dances and mod-morph cases, at any depth (`LG(PERIOD)`). No note: the key is the same.
- **"The same key" means the same HID usage: modifiers, page and id.** The table holds every `keys.h` name that the converter refuses and whose usage the converter gives, under another name, exactly as `keys.h` defines it. To derive it, every one of the 644 names in `keys.h` (zmkfirmware/zmk `603bc3c`) was resolved to its usage. Each was read through the converter, and the RMK key it produced was turned back into a usage (`HidKeyCode` below `0xA5` is the keyboard page's id, the system keys are Generic Desktop, the media keys go through `consumer_hid_aliases`). Where several names fit, the target is the converter's own ZMK name, then GLIDE's, then the shortest.
- **A name the converter reads as another usage is never a target.** So `K_VOL_UP` (the keyboard page's volume key) stays refused rather than opening as `VOLU`, which the converter reads as the consumer page's. 100 names are renamed; the other 258 refused names have no RMK key yet and stay refused.

## Alternatives

- A patch to the converter's name table (ADR 0033): a larger change in Rust, for a list GLIDE4RMK can keep and test itself.
- Take GLIDE's keycode catalog as it is: it says which names are one key in ZMK, not how the converter reads them; six of its names would have opened as another key.

## Consequences

- MoErgo and GLIDE files that use ZMK's other names open, import and save; a save writes the converter's name (`DOT` for `PERIOD`).
- A key ZMK defines but RMK cannot send still refuses the file, naming it.
- The converter reads 17 names as another usage than ZMK's (`VOLU`, `VOLD`, `K_PLAY_PAUSE`, `K_EJECT`, `K_WWW`, `K_CALC`, `K_CALCULATOR`, `C_POWER`, `C_SLEEP`, `C_MEDIA_HOME`, `C_PLAY`, and `C_BRI_MIN`/`MAX`/`AUTO` with their long names, which read as Redo, SnapShot and Play). That is the converter's to fix; this table only keeps them out.

## Kept true by

`src/config/zmk-key-aliases.test.ts` (each name opens exactly as its target through the converter), `src/workbench/saved-files.test.ts` (the `go60-ignition` fixture)

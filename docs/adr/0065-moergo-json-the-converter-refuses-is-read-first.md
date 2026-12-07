# 0065. MoErgo JSON that the converter refuses but means something is read in `config/` first

**Status:** Accepted

## Context

A MoErgo Layout Editor file whose hold-tap has `quickTapMs: -1` would not open: "MoErgo JSON has an unreadable 'holdTaps' table: invalid value: integer `-1`, expected u32". The file is valid. MoErgo's schema allows -1 for `quickTapMs` and `requirePriorIdleMs`, ZMK reads any negative value as off (and -1 is its default), GLIDE writes `quickTapMs: -1` on every hold-tap its key editor makes, and GLIDE opens such files. The converter (`moergo-config`, `crates/moergo-config/src/moergo/behaviors.rs`, `HoldTap`) reads both fields as unsigned, so the whole file is refused. ADR 0033 puts converter changes in patches; this one is fixed in GLIDE4RMK's own code instead.

## Decision

- **Before the converter reads a file, `config/` writes such a value the way the converter reads it with the same meaning** (`withOffTimings`, `config/off-timings.ts`, in `parseDocument`): quick tap -1 becomes 0, which RMK takes as quick tap set and off (left out, the key would take the keyboard's own quick tap); prior idle -1 is left out, which RMK reads as not set, as ZMK reads a missing value as -1.
- **The template a MoErgo save renders against is read the same way** (`renderDocument`), so its other behaviors do not hit the same refusal.
- **No note:** nothing is approximated. A save writes quick tap as 0 and leaves prior idle out; both open again as they were saved (GLIDE4RMK Guard's saved-file check, ADR 0036).

## Alternatives

- A patch to the converter (ADR 0033): this fix needs no new Rust and no rebuilt client.
- Reading -1 as "not set" for quick tap: the key would then follow the keyboard's quick tap, which is not what the file says.

## Consequences

- MoErgo and GLIDE files with a hold-tap turned off this way open, import and save.
- The converter still refuses -1 when it is called from anywhere else (the `moergo-control` CLI); a patch upstream would fix both.
- A file opened and saved writes 0 where it said -1: the same meaning in ZMK, a different number in the file.

## Kept true by

`src/config/off-timings.test.ts`, `src/config/moergo-json-off-timings.test.ts`, `src/workbench/saved-files.test.ts` (the `glove80-ignition` and `go60-ignition` fixtures)

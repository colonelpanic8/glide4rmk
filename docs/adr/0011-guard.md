# 0011. GLIDE4RMK Guard: one gate for every key write

**Status:** Accepted

## Context

GLIDE has GLIDE Guard: everything that protects a layout from being corrupted, behind one commit gate that every edit passes, with one label and three ways to speak (it asks, it stops, it fixes quietly). GLIDE4RMK had pieces of this (verified layer rewrites, the reference graph, morse entries kept when they are shared) but no gate: an ordinary key edit, in Live or in the draft, was never judged. RMK stores every write at once, so in Live a broken change is on the keyboard before anyone notices. ADR 0003 already decided that integrity compares a change before and after and reports only what the change introduced; this builds it.

## Decision

- **The rules are domain logic**, on the reference graph: `src/domain/guard.ts` (`GUARD_RULES`, `judgeChange(before, after)`). Each rule has a tier: **stop** (the change is not made) or **ask** (made only after a yes). A finding names what is broken (a layer or slot) and the places that cause it. Only what the change itself breaks is reported; a layout that was already odd is never blamed on the next edit.
- **The first rules:** a key, combo or fork pointing at a layer, macro, morse slot, combo or fork that does not exist (stop); a layer with keys on it that could be reached and no longer can (ask). Tap-hold profiles are not judged yet.
- **A layer is followed across a move** (December 2026): each side gives its layer slots with their names (`GuardInput.metadata`), and the reachability rule matches the layers by name (`layerSlotMapping`, `model/layer-structure.ts`), so a move, delete or add is judged layer by layer, not slot by slot. Judged by slot, a move that put an unreached layer where a reached one had been read as cutting it off.
- **One door:** Guard wraps the io (`src/ui/guard/guardIo.ts`, set up in `Workbench.tsx`), so every key write passes it in Live and in Draft. Several keys that form one change (a swap, a transform) go through `io.writeKeys` and are judged together, so a swap never asks halfway. Send checks the draft again for stops only (each change was judged when it was made); a draft kept from an older session cannot put a broken reference on the keyboard.
- **On by default below the screen** (December 2026): `makeIo` judges every commit with Guard (`workbench/guard.ts`, `guardOf`) unless its caller passes another judge. With nobody to ask (a test, a script, later WebMCP) an ask is a no. The screen's `guardJudge` is the same judge with its words and questions; a test that wants no Guard passes `passEverything`.
- **One voice:** the shield and "GLIDE4RMK Guard" (`GuardLabel`) wherever Guard speaks. It asks with `askConfirm({ guard: true, details })`: a headline with counts, one calm line, Show details / Reject / Approve. It stops with a labelled note that starts "Nothing was changed: …". It speaks only when it acts. Words: `src/ui/guard/words.ts`. A refusal returns `{ ok: false, guarded: true }` so callers do not add an error of their own.

## Alternatives

- Pieces of protection where each screen remembered them (the state before): an ordinary key edit was never judged, and in Live a broken layout is stored at once.

## Consequences

- A new rule is one entry in `GUARD_RULES` with its test; screens never decide integrity.
- Check my layout will show the same rules on demand. Combos, morse, macros and settings join Guard as they join the draft.
- Undo and redo restore an earlier state and are not judged; draft restore is covered by the check at Send.

## Kept true by

`src/domain/guard.test.ts`, `src/workbench/guard.test.ts`, `src/ui/guard/guardIo.test.ts`

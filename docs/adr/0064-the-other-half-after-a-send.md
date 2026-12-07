# 0064. After lights are sent, the keyboard says whether its other half took them

**Status:** Accepted

## Context

On a split keyboard the half the host talks to stores the lights and passes them on to the other half. The MoErgo firmware could fail to pass a large lighting table on: the left half showed the new lights, the right half kept its old ones, and Send said "the keyboard has them all", which was true of what it stored and not of what you see. The firmware reports how replication stands (`GetLightingReplicaStatus`: whether the halves are linked, whether a change waits to be passed on, whether the other half acknowledged it), and the Rust Rynk client reads it, but the browser's client did not list the command.

## Decision

- **The session says what the other half shows:** `session.lighting.otherHalf()` is `current`, `behind` or `unlinked`, from the keyboard's replication status (`session/other-half.ts`), or null where the keyboard does not say (one piece, firmware without the status). The simulated boards answer it from their spec (`otherHalf`); a file has no other half.
- **A send that changed lights asks, a few times while the keyboard settles,** and keeps the answer in `state.device.otherHalf` (`workbench/draft/other-half.ts`, in Draft and Live alike). Send itself is done before that and says what it stored, as before.
- **The connection chip shows it** while the other half is behind or not linked, in both voices, with Check again (`io.checkOtherHalf`, `ui/draft/OtherHalfPill.tsx`). It names no board and holds no number: what is wrong is the keyboard's to say.
- **The browser's client gets the command as a patch in the flake,** as ADR 0033 does for the converter: `nix/patches/rmk-rynk-wasm-replica-status.patch`, listed in `rmkPatches` and applied on top of the pinned `rmk` when `rynk-wasm` is built, recorded in its `build-rev.json`. It changes only the client; the keyboard's firmware is not built here.

## Alternatives

- Infer it from what the host stored: the host cannot see the other half.
- A toast after Send: Live's sends have no one place that shows results, and a toast is gone before you look at the keyboard.

## Consequences

- A firmware that cannot pass a table on is seen at once, by anyone who sends lights, without reading a console log.
- Sending lights asks the keyboard up to a few seconds' more questions after the send.
- Until the change that adds the patch is merged, a session without Nix tests against the unpatched client on `ci/vendor-wasm-out` (ADR 0033); CI builds the patched one.

## Kept true by

`src/session/other-half.test.ts`, `src/ui/draft/OtherHalf.click.test.tsx`, `src/session/contract.ts` (`other-half-said`)

# 0055. Live's single edits are commits

**Status:** Accepted

## Context

ADR 0012 gave the keyboard one write path, and operations, imports, Undo and Send took it. A single edit in Live (a key, an encoder, a combo, morse or fork slot, behavior timing, the default layer, lights on or off, layer policy, wake layers, the effect) still called the session itself from `workbench/io-*.ts`: an optimistic write and a hand-written rollback per kind, with no fresh read and no three-way check. A change made on the keyboard elsewhere was overwritten: a key is stored by its whole row, so writing one key could put back its neighbours as the workbench last saw them.

## Decision

- **A single Live edit is one commit** (`commitValues`, `workbench/apply.ts`): what you want gets the new value, and the commit is sent at once through Send's path, its own items without asking, all or nothing. It is one Undo step, as any commit.
- **Guard judges it once, in front of the io** (`ui/guard/guardIo.ts`), as before; the commit is marked `judged` so it does not ask again.
- **Draft is unchanged:** the same edits change what you want and wait for Send.
- **A guard keeps it:** `src/architecture/live-writes.ts` fails on any `session.…set…(`/`replace`/`clear`/`write`/`delete` call in `workbench/io-*.ts`. Only the try-out lights, which are never stored, write the overlay directly (`io-try-out.ts`).

## Alternatives

- Keep the direct writes and add a fresh read before each: a second write path with its own rollback, to keep in step with Send's.
- Write the one key with `setKey` after the fresh read: the firmware stores the row anyway, and the three-way check would still be missing.

## Consequences

- A key changed on the keyboard meanwhile is kept; a clash on the same item is held back as in any Live commit.
- A single Live edit reads the whole keyboard before and after, as every send does; over Bluetooth a key takes longer. Reading only the planned parts would help every send (docs/specs/sync.md, Known limits).
- The optimistic write actions (`keyWriteStart` … `fieldWriteErr`, the encoder and slot writes, `defaultLayer`, `layerMetadataSet`, `scenePolicySet`, `wakeLayersSet`, `extensionStateSet`) are gone, and with them `state.pending` and its per-item "Writing…" and "Write failed" lines: a Live edit is a send, so it is busy and fails as a send does (`busy.batchBusy`, `batchError`, shown by the connection chip).

## Kept true by

`src/architecture/live-writes.test.ts`, `src/workbench/io-live.test.ts`, `src/workbench/draft/history.test.ts`

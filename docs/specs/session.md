# The session

The one interface to a keyboard (`src/session/types.ts`, `RynkSession`): the transports (WebHID, Web Bluetooth, Web Serial, the desktop and Android apps), the simulated boards (`src/session/mock/`) and layout files (`src/session/offline/`) all implement it. Decisions: ADR 0002 (capabilities and typed errors), 0012 (the write path above it).

## What it promises

The promises every session keeps are listed once, as checks, in `src/session/contract.ts` (`SESSION_CONTRACT`):

- **The capabilities are stable:** read twice, they are the same; screens resolve them once, at connect.
- **The keymap has the shape the capabilities give:** every layer, each rows × cols keys, row-major; the default layer is one of them; every layer has metadata; every encoder can be read on every layer.
- **The tables are sized as said:** combos, morse and forks have exactly the slots the capabilities count.
- **What is missing says so:** a keyboard without lighting fails its lighting reads as unsupported (`isUnsupportedError`), never with made-up values.
- **Writes read back as written** (checked only when asked, and put back afterwards): a row, without touching the other rows; a combo, morse or fork slot, without touching the others; the behavior timing; the macro region.

## Checking a keyboard

- **In the tests:** `src/session/contract.test.ts` runs every promise on each simulated board (Glove80, ortho 60, stub 48, plain 36 without RGB) and on the Glove80 and Go60 layout files, then the whole list with writes, and checks that the writes left the keyboard as it was.
- **On a real keyboard, by hand:** in the browser's console, `localStorage.setItem("rynk:contract", "1")`, reload and connect; then `await rynkContract()` checks the read-only promises and `await rynkContract({ writes: true })` the writes too (each puts back what it changed). The results are printed as a table: kept, broken (with why) or skipped. A new board's firmware is checked against the same list.

## Files

`src/session/types.ts`, `contract.ts`, `errors.ts`, `unsupported.ts`; transports in `webhid/`, `webbluetooth/`, `webserial/`, `native/`, `native-ble/`, `link-session.ts`; `mock/`, `offline/`; `src/ui/device/useContractHandle.ts`.

## Tests

`src/session/contract.test.ts`; `errors.test.ts`; `link-session.test.ts`, `link-session.session.test.ts`; `src/session/mock/mock.test.ts`.

## Known limits

- The contract is checked on a real keyboard only by hand; CI has none (todo 22).
- Bluetooth, pointing and the lighting tables' own promises are not in the list yet.

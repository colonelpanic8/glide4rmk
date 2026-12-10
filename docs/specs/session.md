# The session

The one interface to a keyboard (`src/session/types.ts`, `RynkSession`): the transports (WebHID, Web Bluetooth, Web Serial, the desktop and Android apps), the simulated boards (`src/session/mock/`) and layout files (`src/session/offline/`) all implement it. A layout file opens on the board it is for (ADR 0034); a new layout is the board's template file from its profile, opened the same way and named `untitled-<board>.toml` (`openOfflineLayout`, ADR 0067). Decisions: ADR 0002 (capabilities and typed errors), 0012 (the write path above it).

## What it promises

The promises every session keeps are listed once, as checks, in `src/session/contract.ts` (`SESSION_CONTRACT`):

- **The capabilities are stable:** read twice, they are the same; screens resolve them once, at connect.
- **The keymap has the shape the capabilities give:** every layer, each rows × cols keys, row-major; the default layer is one of them; every layer has metadata; every encoder can be read on every layer.
- **The tables are sized as said:** combos, morse and forks have exactly the slots the capabilities count.
- **Bluetooth as counted:** the connection reports exactly the host profiles the capabilities count, then the dongle's if there is one, and the selected one is among them; a keyboard without Bluetooth counts and reports none.
- **The lighting tables as sized:** the scene table and the rule table each hold no more than the capacity their status reports, and as many as it says; a scene names a layer the keyboard has, and a key has at most one scene cell per layer.
- **The other half said:** asked about its other half's lights, a keyboard answers current, behind or unlinked, or says nothing; one in one piece says nothing, and one without lighting fails the read as unsupported (ADR 0064).
- **Pointing where it is:** a keyboard with pointing reads a configuration whose counts fit its lists.
- **The prior-idle time is one setting:** the behavior timing and the behavior options report the same value (a layout file keeps it once; the simulated boards keep it once too, whichever is written).
- **What is missing says so:** a keyboard without lighting fails its lighting reads as unsupported (`isUnsupportedError`), never with made-up values; so does a keyboard without a scene table, a rule table or pointing, for that surface.
- **Writes read back as written** (checked only when asked, and put back afterwards): a row, without touching the other rows; a combo, morse or fork slot, without touching the others; the behavior timing; the macro region; another Bluetooth profile selected (and one past the last refused; any refused without Bluetooth), never over a Bluetooth link, which it would drop; the pointing configuration written back as read, its revision moved on, only where the keyboard has pointing (a promise may ask the keyboard whether it applies: `appliesTo(caps, session)`).

## Checking a keyboard

- **In the tests:** `src/session/contract.test.ts` runs every promise on each simulated board (Glove80, ortho 60, stub 48, plain 36 without RGB, Bluetooth or pointing) and on the Glove80 and Go60 layout files and a Glove80 file without lighting or pointing, then the whole list with writes, and checks that the writes left the keyboard as it was.
- **On a real keyboard, by hand:** in the browser's console, `localStorage.setItem("rynk:contract", "1")`, reload and connect; then `await rynkContract()` checks the read-only promises and `await rynkContract({ writes: true })` the writes too (each puts back what it changed). The results are printed as a table: kept, broken (with why) or skipped. A new board's firmware is checked against the same list.

## Files

`src/session/types.ts`, `contract.ts`, `contract-flag.ts`, `errors.ts`, `unsupported.ts`; transports in `webhid/`, `webbluetooth/`, `webserial/`, `native/`, `native-ble/`, and their shared core `link-session.ts` with its parts by topic (`link-watchdog.ts`, `link-keymap.ts`, `link-lighting.ts`, `link-lighting-reads.ts`); `mock/`, `offline/`; `src/ui/device/useContractHandle.ts`.

## Tests

`src/session/contract.test.ts`; `src/workbench/prior-idle.test.ts` (a prior-idle time of 0 through a TOML file on the plain fixture and the Glove80; the plain 36 has no file); `errors.test.ts`; `link-session.test.ts`, `link-session.session.test.ts`; `src/session/mock/mock.test.ts`.

## Known limits

- The contract is checked on a real keyboard only by hand; CI has none (todo 22).
- The lighting tables are checked for size and for saying so when absent, not yet for a write read back; nor is the split link, the matrix or the effect program.

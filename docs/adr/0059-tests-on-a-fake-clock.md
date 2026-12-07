# 0059. Tests wait on a fake clock where a screen waits; the simulated board answers at once

**Status:** Accepted

**History:** Accepted. Amends ADR 0030 ("mounted tests wait on real time where the screen does") for todo 20.

## Context

A test that checks a pause (Live's own send after 600 ms, the kept draft 400 ms after a change, try-out lights 200 ms after the last one) waited that long in real time: `ui/draft/DraftKeeper.click.test.tsx` and `workbench/io-try-out.test.ts` were the two slowest files, mostly asleep. The simulated board answered each call on a timer even at no latency, so opening a Glove80 in a test cost tens of milliseconds of timers. And the click harness's `run(step)` did not wait for a step that returned a promise: after an Undo in Draft on the simulated Glove80 the `act()` scope stayed open, and a screen mounted in the next test stopped redrawing.

## Decision

- **A test that checks a pause runs on a fake clock:** `vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })` in its `beforeEach`, real timers back in `afterEach`. The click harness (`src/test/mount.tsx`) works under either: `settle` turns the event loop (`setImmediate`) instead of waiting on a timer, and `wait(ms)` and `until` move a fake clock on at once. A core test moves it with `vi.advanceTimersByTimeAsync`.
- **The simulated board answers on the microtask queue at no latency** (`session/mock/latency.ts`): still later, never in the same tick, but with no timer, so it answers under a fake clock and costs nothing while the suite runs.
- **`run(step)` waits for the step** when it returns a promise, inside `act()`, so no update spills into the next test (`src/test/mount.click.test.tsx`).
- **`npm run t:related -- <files>`** runs only the tests whose imports reach the files given (`vitest related`), with the quiet report of `npm run t`.

## Alternatives

- A knob per pause, set short in tests: each screen would carry a test-only setting, and the test would still wait.
- Fake timers for every click test: a test that waits for nothing gains nothing, and a real clock stays the default where a test does not ask.

## Consequences

- A test of a pause states the pause it checks, not the time it takes; it runs in milliseconds.
- A test that needs the board's answers to arrive later than other work (latency, ordering) sets its own latency with `setSimulatedLatency`, as before.

## Kept true by

`src/test/mount.click.test.tsx`, `src/ui/draft/DraftKeeper.click.test.tsx`, `src/workbench/io-try-out.test.ts`

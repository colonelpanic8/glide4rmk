// The request watchdog every LinkSession puts on its client: a request the
// keyboard does not answer in time ends the link, since a late answer would be
// read as the answer to the next request. Requests that may wait on flash get
// a longer budget. Every request is recorded in the session's trace.

import { SessionError } from "./errors";
import type { SessionLog } from "./diagnostics";

/** How long one device request may go unanswered before the link is declared
 *  dead. Requests settle in single-digit milliseconds on a healthy link, so
 *  this only ever fires on a device that has genuinely stopped answering. */
export const REQUEST_TIMEOUT_MS = 5_000;

/** Budget for a request the firmware may hold behind flash work. A keymap
 *  write is queued for persistence before it is answered, and on a nearly
 *  full settings store one write in a few dozen pays a sequential-storage
 *  page migration of tens of seconds, during which the session answers
 *  nothing at all. Firmware with the larger store and `Busy` backpressure
 *  keeps every write under two seconds; this covers the older builds. */
export const FLASH_TIMEOUT_MS = 120_000;

/** Requests the firmware answers only once queued flash work lets it: every
 *  write, plus the layer-metadata read it serves behind queued writes. */
export function waitsForFlash(op: string): boolean {
  return (
    /^(set|put|commit|begin|clear|unset|delete|write|reset)_/.test(op) ||
    op === "get_layer_metadata" ||
    op === "storage_reset"
  );
}

export class RequestTimeout extends SessionError {
  readonly op: string;
  readonly timeoutMs: number;

  constructor(op: string, timeoutMs: number) {
    super("timeout", `the keyboard did not answer ${op} within ${timeoutMs}ms — the link was closed`);
    this.op = op;
    this.timeoutMs = timeoutMs;
    this.name = "RequestTimeout";
  }
}

/** Requests that are parked by design and must never be timed out. */
const UNWATCHED_CALLS = new Set(["next_topic", "free"]);

/** Polled many times a second by the matrix tester and live view; recording
 *  each success would evict everything else from the diagnostics ring within
 *  seconds. Failures and timeouts are still recorded. */
const QUIET_CALLS = new Set(["get_matrix_state"]);

/**
 * Put a watchdog on every request the driver makes.
 *
 * Without this a dropped response wedges the session permanently: the wasm
 * call never settles, so the caller's promise never settles, and the
 * serializing queue behind it never advances again.
 *
 * A timeout cannot be a local failure. The protocol allows one request in
 * flight, so a response that arrives after we gave up would be read as the
 * answer to whatever request ran next — every later read would be silently
 * wrong. `onTimeout` therefore ends the link, and the session reports a
 * disconnect rather than carrying on against a stream it can no longer trust.
 */
export function watchdogClient<T extends object>(
  client: T,
  {
    timeoutMs,
    flashTimeoutMs,
    onTimeout,
    log,
    assertOpen,
  }: {
    timeoutMs: number;
    /** Budget for ops `waitsForFlash` names; defaults to `timeoutMs`. */
    flashTimeoutMs?: number;
    onTimeout: (op: string) => void;
    log?: SessionLog;
    assertOpen?: () => void;
  },
): T {
  if (timeoutMs <= 0 && !log && !assertOpen) return client;
  return new Proxy(client, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown;
      if (typeof value !== "function" || UNWATCHED_CALLS.has(String(prop))) return value;
      const op = String(prop);
      const budgetMs = flashTimeoutMs !== undefined && waitsForFlash(op) ? flashTimeoutMs : timeoutMs;
      return (...args: unknown[]) => {
        assertOpen?.();
        const result = (value as (...a: unknown[]) => unknown).apply(target, args);
        if (!(result instanceof Promise)) return result;
        const started = performance.now();
        const record = (outcome: "ok" | "error" | "timeout", detail?: unknown) =>
          log?.request({
            op,
            at: Date.now(),
            durationMs: performance.now() - started,
            outcome,
            detail: detail === undefined ? undefined : errorText(detail),
          });
        return new Promise((resolve, reject) => {
          let finished = false;
          const timer =
            budgetMs > 0
              ? setTimeout(() => {
                  finished = true;
                  const failure = new RequestTimeout(op, budgetMs);
                  record("timeout", failure);
                  onTimeout(op);
                  reject(failure);
                }, budgetMs)
              : undefined;
          result.then(
            (settled) => {
              if (finished) return;
              finished = true;
              clearTimeout(timer);
              if (!QUIET_CALLS.has(op)) record("ok");
              resolve(settled);
            },
            (error: unknown) => {
              if (finished) return;
              finished = true;
              clearTimeout(timer);
              record("error", error);
              reject(error);
            },
          );
        });
      };
    },
  });
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

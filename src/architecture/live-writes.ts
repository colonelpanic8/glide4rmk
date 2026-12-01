// Every change the io makes reaches the keyboard through the one write path
// (ADR 0012, 0021; docs/specs/sync.md): a commit sent by Send's path, which reads
// fresh, checks nothing changed on the keyboard since, writes only the difference
// and reads it back. A `session.…set…(` call in an io part would skip all of
// that, so this guard finds them in `src/workbench/io-*.ts` (todo 2). Two parts
// write directly, each only its own kind: the try-out lights, the keyboard's
// overlay, never stored, so not part of what you want (io-try-out.ts); and the
// device settings, `session.device`, which no layout keeps (io-device.ts, ADR
// 0056). No baseline: there are none left.
//
// Pure: it works on file text, so the rule can be tested without a file system.

import type { Violation } from "./boundaries";

export const LIVE_WRITE_RULE = "io-writes-only-through-the-write-path";

export const LIVE_WRITE_WHY =
  "Change what you want (draft, or commitValues/commitImage in workbench/apply.ts); Send's path writes the keyboard. Only try-out lights write the overlay directly, and only io-device.ts writes session.device (ADR 0056).";

/** A session call whose last name is a write: set…, replace…, clear…, write…, delete…, remove…, add…, forget…. */
const SESSION_WRITE = /\bsession\.((?:[\w$]+\.)*)((?:set|replace|clear|write|delete|remove|add|forget)[\w$]*)\s*\(/g;

/** The parts that may skip the path, each for its own kind of write only:
 *  try-out lights on the overlay, and device settings (ADR 0056). */
const DIRECT: Readonly<Record<string, (call: string) => boolean>> = {
  "src/workbench/io-try-out.ts": (call) => call === "lighting.replaceOverlay" || call === "lighting.clearOverlay",
  "src/workbench/io-device.ts": (call) => call.startsWith("device."),
};

/** Whether the guard applies to a file: the io's parts, not their tests. */
export function isLiveWriteChecked(path: string): boolean {
  return /^src\/workbench\/io-[\w-]+\.ts$/.test(path) && !path.endsWith(".test.ts");
}

export function findLiveWrites(files: Readonly<Record<string, string>>): Violation[] {
  const found: Violation[] = [];
  for (const [path, text] of Object.entries(files)) {
    if (!isLiveWriteChecked(path)) continue;
    for (const match of text.matchAll(SESSION_WRITE)) {
      const call = `${match[1]}${match[2]}`;
      if (DIRECT[path]?.(call)) continue;
      found.push({ rule: LIVE_WRITE_RULE, from: path, to: `session.${call}` });
    }
  }
  return found;
}

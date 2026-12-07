// A hold-tap's quick tap or prior idle at -1 in MoErgo JSON. That is ZMK's
// "off", and its default: MoErgo's schema allows -1 for `quickTapMs` and
// `requirePriorIdleMs`, and GLIDE writes `quickTapMs: -1` on every hold-tap its
// key editor makes. The converter reads both as unsigned and refuses the whole
// file. Read here before it, each in the form the converter takes that means
// the same:
// - quick tap -1 is 0: RMK's quick tap explicitly set to 0 is off. Left out, it
//   would take the keyboard's own quick tap instead.
// - prior idle -1 is left out: RMK has no explicit off for it, and a hold-tap
//   without one is what ZMK reads as -1. (The keyboard's own prior idle only
//   applies with flow tap, which a MoErgo file never turns on.)
// Nothing is approximated, so there is no note. Pure.

type Entry = Record<string, unknown>;

const isOff = (value: unknown): boolean => typeof value === "number" && value < 0;

/** What a hold-tap with these timings means, written the way the converter reads it. */
function readable(holdTap: Entry): Entry {
  const read = { ...holdTap };
  if (isOff(read.quickTapMs)) read.quickTapMs = 0;
  if (isOff(read.requirePriorIdleMs)) delete read.requirePriorIdleMs;
  return read;
}

/** `text` with each hold-tap's quick tap or prior idle at -1 (or below) read as
 *  above. The same text when there is none, or when it is not MoErgo JSON. */
export function withOffTimings(text: string): string {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return text; // TOML, or broken: the reader says why
  }
  if (typeof document !== "object" || document === null || Array.isArray(document)) return text;
  const { holdTaps } = document as Entry;
  if (!Array.isArray(holdTaps)) return text;
  const entries = holdTaps.filter((entry): entry is Entry => typeof entry === "object" && entry !== null);
  if (!entries.some((entry) => isOff(entry.quickTapMs) || isOff(entry.requirePriorIdleMs))) return text;
  const read = holdTaps.map((entry: unknown) => (typeof entry === "object" && entry !== null ? readable(entry as Entry) : entry));
  return JSON.stringify({ ...(document as Entry), holdTaps: read }, null, 2);
}

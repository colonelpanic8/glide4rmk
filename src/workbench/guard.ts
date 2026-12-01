// GLIDE4RMK Guard as the io's judge (ADR 0011, 0019): every caller of `makeIo`
// gets it unless it passes another judge. A stop refuses the change. An ask
// needs someone to answer; the screen passes `ask` (a question in a window),
// any other caller (a test, later WebMCP) has nobody to ask, so the change is refused.

import { judgeChange, type GuardFinding } from "../domain";
import { guardInputOf } from "../operations";
import type { KeyboardImage } from "../sync";
import type { Judge } from "./apply";

export interface GuardVoice {
  /** What a refusal says when the change breaks a reference. */
  stopped?(stops: readonly GuardFinding[], after: KeyboardImage): string;
  /** Whether the person lets a change that cuts layers off go ahead; without one, it does not. */
  ask?(asks: readonly GuardFinding[], after: KeyboardImage): Promise<boolean>;
}

const plainStop = (stops: readonly GuardFinding[]) =>
  `Nothing was changed: ${stops.length === 1 ? "a layer or slot it points at does not exist" : `${stops.length} layers and slots it points at do not exist`}`;

/** Guard's judge for a board with `cols` columns. */
export function guardOf(cols: number, voice: GuardVoice = {}): Judge {
  return async (before, after) => {
    const findings = judgeChange(guardInputOf(before, cols), guardInputOf(after, cols));
    const stops = findings.filter((finding) => finding.tier === "stop");
    if (stops.length > 0) return { ok: false, message: (voice.stopped ?? plainStop)(stops, after), guarded: true };
    const asks = findings.filter((finding) => finding.tier === "ask");
    if (asks.length === 0) return { ok: true };
    if (voice.ask && (await voice.ask(asks, after))) return { ok: true };
    return {
      ok: false,
      message: voice.ask ? "Rejected, so nothing was changed" : "Nothing was changed: it cuts layers off, and nobody was asked",
      guarded: true,
    };
  };
}

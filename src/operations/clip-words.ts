// What a paste says when it stops or notes something, as GLIDE words it
// (docs/specs/magic-clipboard.md, "Messages that stop a paste"). Pure.

import { profileById } from "../model/boards/profiles";

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const boardName = (id: string | null) => (id === null ? "another keyboard" : `a ${profileById(id)?.name ?? id}`);

/** Why layers or combos from another board cannot be pasted here (key numbers
 *  mean other keys there), or null when they come from this board. */
export function boardMismatch(from: string | null, here: string | null, subject: string): string | null {
  if (from === here) return null;
  return `${subject} copied on ${boardName(from)} and can't be pasted on ${boardName(here)}: key numbers mean other keys there.`;
}

/** The clipboard holds our text, but from another version. */
export const OTHER_VERSION = "The clipboard holds something this version of GLIDE4RMK can't paste. Copy it again.";

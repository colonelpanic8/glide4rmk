// What a profile's hold-trigger keys mean, in a few words, for its card and
// the keys pane: "Only these 3 keys", "None selected: every key".

import type { MatrixPosition } from "../../../model/action-types";
import { useTerms } from "../../terms";

export const keysWord = (count: number) => `${count} key${count === 1 ? "" : "s"}`;

/** What the keys mean for this profile, for its card and the pane: "Only these 3 keys". */
export function useHoldKeysSummary(): (keys: readonly MatrixPosition[], boardDefault: number) => string {
  const term = useTerms();
  return (keys, boardDefault) =>
    keys.length > 0 ? term("holdKeys.some", { count: keysWord(keys.length) }) : boardDefault > 0 ? term("holdKeys.inherit", { count: keysWord(boardDefault) }) : term("holdKeys.every");
}

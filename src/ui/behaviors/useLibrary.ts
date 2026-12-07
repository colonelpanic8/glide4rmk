// What the Behavior Library and All your behaviors read: the workbench's
// behaviors as rows' input, with how each is used: the usage report, read from
// what you want (ADR 0020, 0053).

import { useWorkbench } from "../state";
import { macroOpsOf, morseProfilesOf } from "../../model/wanted";
import { useWording } from "../terms";
import { useTextContext } from "../useKeyText";
import { useUsageReport } from "./useUsage";
import type { LibraryInput } from "./library";

export function useLibraryInput(): LibraryInput {
  const { state } = useWorkbench();
  const usage = useUsageReport();
  const wording = useWording();
  const text = useTextContext();
  const { morse, forks } = state.want;
  return { usage, macroOps: macroOpsOf(state), morse, forks, profiles: morseProfilesOf(state), labels: state.labels, wording, text };
}

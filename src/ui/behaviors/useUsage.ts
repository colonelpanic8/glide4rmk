// The usage report (what refers to what) for what you want (`state.want`), so it
// follows an edit in Draft before Send; shared by the Behavior Library and All
// your behaviors so both read the same facts.

import { useMemo } from "react";
import { useWorkbench } from "../state";
import { analyzeUsage, usageInputOf, type UsageReport } from "../../workbench/usage";

export function useUsageReport(): UsageReport {
  const { bundle, state } = useWorkbench();
  const cols = bundle.caps.num_cols;
  const { want } = state;
  return useMemo(() => analyzeUsage(usageInputOf(want, cols)), [want, cols]);
}

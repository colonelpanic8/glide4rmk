// The usage report (what refers to what) for what you want (`wantOf`), so it
// follows an edit in Draft before Send; shared by the Behavior Library and All
// your behaviors so both read the same facts.

import { useMemo } from "react";
import { useWorkbench } from "../state";
import { analyzeUsage, usageInputOf, type UsageReport } from "../../workbench/usage";
import { wantOf } from "../../workbench/draft/want";

export function useUsageReport(): UsageReport {
  const { bundle, state } = useWorkbench();
  const cols = bundle.caps.num_cols;
  const { layers, encoders, defaultLayer, layerMetadata, combos, morse, forks, macroOps, morseProfiles } = state;
  return useMemo(
    () => analyzeUsage(usageInputOf(wantOf(state), cols)),
    // What you want changes with these; the rest of the state does not change what refers to what.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layers, encoders, defaultLayer, layerMetadata, combos, morse, forks, macroOps, morseProfiles, cols],
  );
}

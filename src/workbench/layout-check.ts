// Layout check engine (todo 31): one pure pass over what you want (`state.want`)
// that returns everything that looks wrong — broken references (Guard's rules),
// unreachable layers, keys that send nothing, broken/incomplete combos, unused
// or non-firing behaviors, and saved-file round-trip issues (`config/saved-check.ts`)
// — each with its severity, explanation, and navigation target.

import type { Fork } from "../vendor/rynk-wasm/rynk_wasm";
import type { SavedCheck } from "../config/saved-check";
import { buildGraph, dangling, keyActionIsBound, refKey, type Ref } from "../domain";
import { noLabels, type BehaviorKind } from "../model/behavior-labels";
import { layerName as nameOfLayer } from "../model/layer-names";
import { decodeMacros, macroActions } from "../model/macros";
import { forkIsEmpty, morseIsEmpty } from "../model/slots";
import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";
import { ownBehaviorName } from "./behavior-rows";
import {
  checkComboBindings,
  checkKeyBindings,
  forkOutputEmpty,
  macroSendsNothing,
  morseSendsNothing,
} from "./layout-check-keys";
import {
  CHECK_CATEGORIES,
  type CheckCategory,
  type CheckSeverity,
  type CheckTarget,
  type LayoutCheckInput,
  type LayoutCheckReport,
  type LayoutFinding,
} from "./layout-check-types";
import { analyzeUsage, usageInputOf } from "./usage";

export * from "./layout-check-types";
export { macroSendsNothing, morseSendsNothing };

/** Builds `LayoutCheckInput` from the open workbench's current wanted state. */
export function layoutCheckInputOf(
  state: Pick<WorkbenchState, "want" | "labels" | "morseProfileCapacity">,
  bundle: Pick<ConnectedBundle, "caps" | "model" | "incompleteReads">,
  options?: { savedCheck?: SavedCheck | null; savedFormat?: string },
): LayoutCheckInput {
  return {
    image: state.want,
    cols: bundle.caps.num_cols,
    physicalKeys: bundle.model.keys.map(({ row, col }) => ({ row, col })),
    profileCount: state.morseProfileCapacity > 0 ? state.morseProfileCapacity : undefined,
    labels: state.labels,
    incompleteReads: bundle.incompleteReads,
    savedCheck: options?.savedCheck ?? null,
    savedFormat: options?.savedFormat,
  };
}

function targetOfRef(ref: Ref, cols: number): CheckTarget | null {
  switch (ref.kind) {
    case "cell":
      return { kind: "key", layer: ref.layer, row: Math.floor(ref.offset / cols), col: ref.offset % cols };
    case "encoder":
      return { kind: "encoder", layer: ref.layer, id: ref.index };
    case "layer":
      return { kind: "layer", layer: ref.index };
    case "combo":
      return { kind: "combo", index: ref.index };
    case "fork":
      return { kind: "behavior", behavior: "forks", slot: ref.index };
    case "morse":
      return { kind: "behavior", behavior: "morse", slot: ref.index };
    case "macro":
      return { kind: "behavior", behavior: "macros", slot: ref.index };
    case "profile":
      return { kind: "behavior", behavior: "profiles", slot: ref.index };
  }
}

function refText(ref: Ref, cols: number, layerName: (layer: number) => string): string {
  switch (ref.kind) {
    case "cell":
      return `${layerName(ref.layer)} · r${Math.floor(ref.offset / cols)}c${ref.offset % cols}`;
    case "encoder":
      return `${layerName(ref.layer)} · encoder ${ref.index}`;
    case "layer":
      return `Layer ${ref.index}`;
    case "macro":
      return `Macro ${ref.index}`;
    case "morse":
      return `Morse ${ref.index}`;
    case "profile":
      return `Profile ${ref.index}`;
    case "combo":
      return `Combo ${ref.index}`;
    case "fork":
      return `Fork ${ref.index}`;
  }
}

/** Findings from a saved-file round-trip check (`config/saved-check.ts`). */
export function savedCheckFindings(check: SavedCheck | null | undefined, format = "layout"): LayoutFinding[] {
  if (!check || check.ok) return [];
  if (!check.opens) {
    return [{
      id: `saved-file-unopenable:${format}`,
      rule: "saved-file-unopenable",
      category: "file",
      severity: "error",
      target: null,
      title: `Saved ${format} file would not open again`,
      explanation: `GLIDE4RMK could not read this layout back as ${format}: ${check.reason}`,
      meta: { rule: "saved-file-unopenable", format, reason: check.reason },
    }];
  }
  return [{
    id: `saved-file-differs:${format}`,
    rule: "saved-file-differs",
    category: "file",
    severity: "warning",
    target: null,
    title: `Saved ${format} file opens as another layout`,
    explanation: "Read back, the saved file differs from what you have now.",
    details: check.differences,
    meta: { rule: "saved-file-differs", format, differences: check.differences },
  }];
}

const SEVERITY_ORDER: Record<CheckSeverity, number> = { error: 0, warning: 1, info: 2 };
const CATEGORY_ORDER: Record<CheckCategory, number> = {
  broken: 0,
  layers: 1,
  keys: 2,
  combos: 3,
  behaviors: 4,
  file: 5,
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Runs every layout check on `input.image` and returns grouped, prioritized findings. */
export function checkLayout(
  input: LayoutCheckInput,
  decode: typeof decodeMacros = decodeMacros,
): LayoutCheckReport {
  const { image, cols, profileCount } = input;
  const findings: LayoutFinding[] = [];
  const seenIds = new Set<string>();
  const addFinding = (finding: LayoutFinding) => {
    if (seenIds.has(finding.id)) return;
    seenIds.add(finding.id);
    findings.push(finding);
  };

  const metadata = image.metadata.length > 0 ? image.metadata : null;
  const layerName = (layer: number): string => nameOfLayer(metadata, layer);
  const profiles = (image.morseProfiles ?? []).flatMap((entry) => (entry ? [entry] : []));
  const profileSlots = new Set(profiles.map((entry) => entry.index));
  const macroOps = image.macroOps ?? [];
  const decodedMacros = decode(macroOps);

  const graph = buildGraph({
    layers: image.layers,
    cols,
    combos: image.combos,
    morse: image.morse,
    forks: image.forks,
    macroCount: decodedMacros.length,
    macroActions: decodedMacros.map(macroActions),
    profileSlots: [...profileSlots],
    profileCount,
    encoders: image.encoders,
  });

  const usage = analyzeUsage(usageInputOf(image, cols), decode);
  const physical = input.physicalKeys && input.physicalKeys.length > 0
    ? new Set(input.physicalKeys.map(({ row, col }) => `${row},${col}`))
    : null;
  const isPhysical = (row: number, col: number) => physical === null || physical.has(`${row},${col}`);
  const occupied = (layer: number): boolean =>
    metadata ? (metadata[layer]?.occupied ?? false) : image.layers[layer]?.some(keyActionIsBound) === true;

  // 1. Broken references (Guard's broken-reference rule across owners and indirect slots).
  const isBrokenTarget = (to: Ref): boolean =>
    to.kind === "profile" ? profileCount !== undefined && to.index >= profileCount : !graph.has(to);
  const addBroken = (from: Ref, to: Ref) => {
    if (!isBrokenTarget(to)) return;
    const key = `${refKey(from)}>${refKey(to)}`;
    addFinding({
      id: `broken-reference:${key}`,
      rule: "broken-reference",
      category: "broken",
      severity: "error",
      target: targetOfRef(from, cols),
      title: `${refText(from, cols, layerName)} points at missing ${refText(to, cols, layerName)}`,
      explanation: `${refText(to, cols, layerName)} does not exist in this layout, so this reference does nothing.`,
      meta: { rule: "broken-reference", owner: from, missing: to },
    });
  };
  for (const edge of dangling(graph)) addBroken(edge.from, edge.to);
  for (const slot of graph.indirect) {
    for (const edge of graph.from(slot)) addBroken(slot, edge.to);
  }

  // 2. Unreachable layers (from usage report / reference graph).
  for (const layer of usage.layers) {
    if (!occupied(layer.layer) || layer.isDefault || layer.reachable) continue;
    const reason = layer.activators.length === 0 ? "no-activator" : "unreachable-chain";
    addFinding({
      id: `unreachable-layer:${layer.layer}`,
      rule: "unreachable-layer",
      category: "layers",
      severity: "warning",
      target: { kind: "layer", layer: layer.layer },
      title: `${layer.name} cannot be reached`,
      explanation:
        reason === "no-activator"
          ? `Nothing turns ${layer.name} on, so its ${plural(layer.boundKeys, "key")} cannot be used.`
          : `${layer.name} is only turned on from layers that cannot be reached from ${layerName(image.defaultLayer)}.`,
      meta: {
        rule: "unreachable-layer",
        layer: layer.layer,
        boundKeys: layer.boundKeys,
        reason,
        defaultLayer: image.defaultLayer,
      },
    });
  }

  // 3. Keys and encoders that send nothing or point at empty slots / vacant layers.
  checkKeyBindings({
    image,
    cols,
    metadata,
    decodedMacros,
    profileSlots,
    profileCount,
    occupied,
    isPhysical,
    layerName,
    addFinding,
  });

  // 4. Combos.
  checkComboBindings(image, usage, decodedMacros, layerName, addFinding);

  // 5. Behaviors: unused macros, morse slots, profiles; forks that can't fire or send nothing.
  const labelCtx = { labels: input.labels ?? noLabels(), profiles };
  const behaviorLabel = (kind: BehaviorKind, slot: number): string => {
    const own = ownBehaviorName(kind, slot, labelCtx);
    if (own) return own;
    const prefix = kind === "macros" ? "Macro" : kind === "morse" ? "Morse" : kind === "forks" ? "Fork" : "Profile";
    return `${prefix} ${slot}`;
  };

  for (const macro of usage.macros) {
    if ((macroOps[macro.index]?.length ?? 0) === 0 || macro.use === "used") continue;
    addFinding({
      id: `unused-behavior:macros:${macro.index}`,
      rule: "unused-behavior",
      category: "behaviors",
      severity: "info",
      target: { kind: "behavior", behavior: "macros", slot: macro.index },
      title: `${behaviorLabel("macros", macro.index)} is not used`,
      explanation:
        macro.use === "only-by-unused"
          ? "Only other unused behaviors refer to this macro."
          : "No key, combo, or fork runs this macro.",
      meta: { rule: "unused-behavior", behavior: "macros", slot: macro.index, use: macro.use },
    });
  }

  for (const slot of usage.morse) {
    if (morseIsEmpty(image.morse[slot.index]) || slot.use === "used") continue;
    addFinding({
      id: `unused-behavior:morse:${slot.index}`,
      rule: "unused-behavior",
      category: "behaviors",
      severity: "info",
      target: { kind: "behavior", behavior: "morse", slot: slot.index },
      title: `${behaviorLabel("morse", slot.index)} is not used`,
      explanation:
        slot.use === "only-by-unused"
          ? "Only other unused behaviors refer to this tap pattern."
          : "No key uses this tap pattern.",
      meta: { rule: "unused-behavior", behavior: "morse", slot: slot.index, use: slot.use },
    });
  }

  for (const profile of usage.profiles) {
    if (profile.use === "used") continue;
    addFinding({
      id: `unused-behavior:profiles:${profile.index}`,
      rule: "unused-behavior",
      category: "behaviors",
      severity: "info",
      target: { kind: "behavior", behavior: "profiles", slot: profile.index },
      title: `${behaviorLabel("profiles", profile.index)} is not used`,
      explanation: "No tap-hold key uses this timing profile.",
      meta: { rule: "unused-behavior", behavior: "profiles", slot: profile.index, use: profile.use },
    });
  }

  image.forks.forEach((fork: Fork, index: number) => {
    if (forkIsEmpty(fork)) return;
    const forkUsage = usage.forks[index];
    if (forkUsage && !forkUsage.triggerBound) {
      addFinding({
        id: `fork-unbound-trigger:${index}`,
        rule: "fork-unbound-trigger",
        category: "behaviors",
        severity: "warning",
        target: { kind: "behavior", behavior: "forks", slot: index },
        title: `${behaviorLabel("forks", index)} can never fire`,
        explanation: "Its trigger action is not bound on any layer or combo output.",
        meta: { rule: "fork-unbound-trigger", fork: index },
      });
    }
    if (
      forkOutputEmpty(fork.positive_output, decodedMacros, image.morse) &&
      forkOutputEmpty(fork.negative_output, decodedMacros, image.morse)
    ) {
      addFinding({
        id: `fork-sends-nothing:${index}`,
        rule: "fork-sends-nothing",
        category: "behaviors",
        severity: "warning",
        target: { kind: "behavior", behavior: "forks", slot: index },
        title: `${behaviorLabel("forks", index)} sends nothing`,
        explanation: "Both its matched and normal outputs are empty.",
        meta: { rule: "fork-sends-nothing", fork: index },
      });
    }
  });

  // 6. File integrity (`config/saved-check.ts`) & incomplete connect reads.
  if (input.incompleteReads && input.incompleteReads.length > 0) {
    addFinding({
      id: "incomplete-read",
      rule: "incomplete-read",
      category: "file",
      severity: "warning",
      target: null,
      title: "Some settings could not be read from the keyboard",
      explanation: "Saving a layout file is disabled until everything reads cleanly.",
      details: input.incompleteReads,
      meta: { rule: "incomplete-read", items: input.incompleteReads },
    });
  }
  for (const finding of savedCheckFindings(input.savedCheck, input.savedFormat)) addFinding(finding);

  findings.sort((a, b) => {
    const cat = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
    if (cat !== 0) return cat;
    return SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
  });

  let error = 0;
  let warning = 0;
  let info = 0;
  for (const finding of findings) {
    if (finding.severity === "error") error += 1;
    else if (finding.severity === "warning") warning += 1;
    else info += 1;
  }

  return {
    findings,
    counts: { total: findings.length, error, warning, info },
  };
}

export { CHECK_CATEGORIES };

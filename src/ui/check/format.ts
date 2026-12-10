// Voice-aware wording for Check my layout findings (todo 31): turns each
// structured finding from `workbench/layout-check.ts` into text in the active
// voice (Friendly | RMK), naming keys by layer and physical position where
// known and behaviors by their user-given name or voice-appropriate kind.

import type { Ref } from "../../domain";
import type { MorseProfileEntry } from "../../model/action-types";
import { labelAt, type BehaviorKind, type BehaviorLabels } from "../../model/behavior-labels";
import type { LayerMetadata } from "../../session/types";
import type { CheckCategory, CheckTarget, KeyOrEncoderPlace, LayoutFinding } from "../../workbench/layout-check";
import { behaviorTitle, LIBRARY_KINDS } from "../behaviors/library";
import { keyAtPosition, keyPlaceName, type AddressableKey } from "../key-address";
import { layerName } from "../layer-names";
import { termFor, type TermId, type Wording } from "../terms";

export interface FormatContext {
  wording: Wording;
  cols: number;
  metadata: readonly LayerMetadata[] | null;
  keys: readonly AddressableKey[];
  labels: BehaviorLabels;
  profiles: readonly MorseProfileEntry[];
}

export interface FormattedFinding {
  title: string;
  explanation: string;
  jumpLabel: string | null;
  details?: readonly string[];
}

const CATEGORY_TERM: Record<CheckCategory, TermId> = {
  broken: "check.cat.broken",
  layers: "check.cat.layers",
  keys: "check.cat.keys",
  combos: "check.cat.combos",
  behaviors: "check.cat.behaviors",
  file: "check.cat.file",
};

export function categoryTitle(category: CheckCategory, wording: Wording): string {
  return termFor(CATEGORY_TERM[category], wording);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function formatKey(layer: number, row: number, col: number, ctx: FormatContext): string {
  const key = keyAtPosition(ctx.keys, { row, col });
  return `${layerName(ctx.metadata, layer)} · ${keyPlaceName(key)}`;
}

function formatPlace(place: KeyOrEncoderPlace, ctx: FormatContext): string {
  if (place.kind === "key") return formatKey(place.layer, place.row, place.col, ctx);
  const encoderWord = ctx.wording === "friendly" ? "knob" : "encoder";
  return `${layerName(ctx.metadata, place.layer)} · ${encoderWord} ${place.id}`;
}

function formatBehavior(kind: BehaviorKind, slot: number, ctx: FormatContext): string {
  return behaviorTitle(kind, slot, { labels: ctx.labels, profiles: ctx.profiles, wording: ctx.wording });
}

function formatCombo(index: number, ctx: FormatContext): string {
  return labelAt(ctx.labels, "combos", index)?.name || `Combo ${index}`;
}

function formatRef(ref: Ref, ctx: FormatContext): string {
  switch (ref.kind) {
    case "cell":
      return formatKey(ref.layer, Math.floor(ref.offset / ctx.cols), ref.offset % ctx.cols, ctx);
    case "encoder":
      return formatPlace({ kind: "encoder", layer: ref.layer, id: ref.index }, ctx);
    case "layer":
      return `Layer ${ref.index}`;
    case "macro":
      return formatBehavior("macros", ref.index, ctx);
    case "morse":
      return formatBehavior("morse", ref.index, ctx);
    case "profile":
      return formatBehavior("profiles", ref.index, ctx);
    case "fork":
      return formatBehavior("forks", ref.index, ctx);
    case "combo":
      return formatCombo(ref.index, ctx);
  }
}

export function formatJumpLabel(target: CheckTarget | null, wording: Wording): string | null {
  if (!target) return null;
  switch (target.kind) {
    case "key":
      return termFor("check.goToKey", wording);
    case "layer":
      return termFor("check.goToLayer", wording);
    case "encoder":
      return termFor("check.goToEncoder", wording);
    case "combo":
      return termFor("check.goToCombo", wording);
    case "behavior":
      return termFor("check.editBehavior", wording, {
        kind: termFor(LIBRARY_KINDS[target.behavior].one, wording).toLowerCase(),
      });
  }
}

/** Formats one structured finding in `ctx.wording`. */
export function formatFinding(finding: LayoutFinding, ctx: FormatContext): FormattedFinding {
  const t = (id: TermId, values?: Record<string, string | number>) => termFor(id, ctx.wording, values);
  const jumpLabel = formatJumpLabel(finding.target, ctx.wording);
  const { meta } = finding;

  switch (meta.rule) {
    case "broken-reference": {
      const owner = formatRef(meta.owner, ctx);
      const missing = formatRef(meta.missing, ctx);
      return {
        title: t("check.brokenRefTitle", { owner, missing }),
        explanation: t("check.brokenRefExplain", { missing }),
        jumpLabel,
      };
    }
    case "unreachable-layer": {
      const layer = layerName(ctx.metadata, meta.layer);
      const base = layerName(ctx.metadata, meta.defaultLayer);
      return {
        title: t("check.unreachableTitle", { layer }),
        explanation:
          meta.reason === "no-activator"
            ? t("check.noActivator", { layer, keys: plural(meta.boundKeys, "key") })
            : t("check.unreachableChain", { layer, base }),
        jumpLabel,
      };
    }
    case "transparent-on-default": {
      const layer = layerName(ctx.metadata, meta.layer);
      const place = formatKey(meta.layer, meta.row, meta.col, ctx);
      return {
        title: t("check.transparentDefaultTitle", { place, layer }),
        explanation: t("check.transparentDefaultExplain", { layer }),
        jumpLabel,
      };
    }
    case "key-empty-macro": {
      const place = formatPlace(meta.place, ctx);
      const macro = formatBehavior("macros", meta.macro, ctx);
      return {
        title: t("check.emptyMacroTitle", { place, macro }),
        explanation: t("check.emptyMacroExplain", { macro }),
        jumpLabel,
      };
    }
    case "key-empty-morse": {
      const place = formatPlace(meta.place, ctx);
      const morse = formatBehavior("morse", meta.morse, ctx);
      return {
        title: t("check.emptyMorseTitle", { place, morse }),
        explanation: t("check.emptyMorseExplain", { morse }),
        jumpLabel,
      };
    }
    case "key-empty-taphold": {
      const place = formatPlace(meta.place, ctx);
      return {
        title: t("check.emptyTapHoldTitle", { place }),
        explanation: meta.kind === "taphold" ? t("check.emptyTapHoldExplain") : t("check.emptyTapExplain"),
        jumpLabel,
      };
    }
    case "key-missing-profile": {
      const place = formatPlace(meta.place, ctx);
      const profile = formatBehavior("profiles", meta.profile, ctx);
      return {
        title: t("check.missingProfileTitle", { place, profile }),
        explanation: t("check.missingProfileExplain", { profile }),
        jumpLabel,
      };
    }
    case "key-vacant-layer": {
      const place = formatPlace(meta.place, ctx);
      const layer = `Layer ${meta.targetLayer}`;
      return {
        title: t("check.vacantLayerTitle", { place, layer }),
        explanation: t("check.vacantLayerExplain", { layer }),
        jumpLabel,
      };
    }
    case "combo-incomplete":
      return {
        title: t(meta.needs === "keys" ? "check.comboNeedsKeys" : "check.comboNeedsAction", {
          name: formatCombo(meta.combo, ctx),
        }),
        explanation: t(meta.needs === "keys" ? "check.comboNeedsKeysExplain" : "check.comboNeedsActionExplain"),
        jumpLabel,
      };
    case "combo-unbound-trigger":
      return {
        title: t("check.comboUnboundTitle", { name: formatCombo(meta.combo, ctx), count: meta.unboundCount }),
        explanation: t("check.comboUnboundExplain"),
        jumpLabel,
      };
    case "combo-unreachable-layer": {
      const layers = meta.layers.map((l) => layerName(ctx.metadata, l)).join(", ");
      return {
        title: t("check.comboUnreachableTitle", { name: formatCombo(meta.combo, ctx), layers }),
        explanation: t("check.comboUnreachableExplain"),
        jumpLabel,
      };
    }
    case "combo-duplicate": {
      const combo = formatCombo(meta.combo, ctx);
      const twin = formatCombo(meta.twin, ctx);
      return {
        title: t("check.comboDuplicateTitle", { combo, twin }),
        explanation: t("check.comboDuplicateExplain", { combo, twin }),
        jumpLabel,
      };
    }
    case "combo-empty-output":
      return {
        title: t("check.comboEmptyOutputTitle", { name: formatCombo(meta.combo, ctx) }),
        explanation: t("check.comboEmptyOutputExplain"),
        jumpLabel,
      };
    case "unused-behavior": {
      const name = formatBehavior(meta.behavior, meta.slot, ctx);
      const kind = termFor(LIBRARY_KINDS[meta.behavior].one, ctx.wording).toLowerCase();
      return {
        title: t("check.unusedBehaviorTitle", { name }),
        explanation: t(meta.use === "only-by-unused" ? "check.unusedOnlyByUnused" : "check.unusedByNone", { kind }),
        jumpLabel,
      };
    }
    case "fork-unbound-trigger": {
      const name = formatBehavior("forks", meta.fork, ctx);
      return {
        title: t("check.forkUnboundTitle", { name }),
        explanation: t("check.forkUnboundExplain"),
        jumpLabel,
      };
    }
    case "fork-sends-nothing": {
      const name = formatBehavior("forks", meta.fork, ctx);
      return {
        title: t("check.forkEmptyTitle", { name }),
        explanation: t("check.forkEmptyExplain"),
        jumpLabel,
      };
    }
    case "incomplete-read":
      return {
        title: t("check.incompleteReadTitle"),
        explanation: t("check.incompleteReadExplain"),
        details: meta.items,
        jumpLabel,
      };
    case "saved-file-unopenable":
      return {
        title: t("check.savedUnopenableTitle", { format: meta.format }),
        explanation: t("check.savedUnopenableExplain", { format: meta.format, reason: meta.reason }),
        jumpLabel,
      };
    case "saved-file-differs":
      return {
        title: t("check.savedDiffersTitle", { format: meta.format }),
        explanation: t("check.savedDiffersExplain"),
        details: meta.differences,
        jumpLabel,
      };
  }
}

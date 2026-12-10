// Types for the layout-check engine (`workbench/layout-check.ts`, todo 31).

import type { SavedCheck } from "../config/saved-check";
import type { Ref } from "../domain";
import type { BehaviorKind, BehaviorLabels } from "../model/behavior-labels";
import type { KeyboardImage } from "../sync/image";

export type CheckSeverity = "error" | "warning" | "info";

export type CheckCategory = "broken" | "layers" | "keys" | "combos" | "behaviors" | "file";

export const CHECK_CATEGORIES: readonly CheckCategory[] = [
  "broken",
  "layers",
  "keys",
  "combos",
  "behaviors",
  "file",
];

export type CheckRuleId =
  | "broken-reference"
  | "unreachable-layer"
  | "transparent-on-default"
  | "key-empty-macro"
  | "key-empty-morse"
  | "key-empty-taphold"
  | "key-missing-profile"
  | "key-vacant-layer"
  | "combo-incomplete"
  | "combo-unbound-trigger"
  | "combo-unreachable-layer"
  | "combo-duplicate"
  | "combo-empty-output"
  | "unused-behavior"
  | "fork-unbound-trigger"
  | "fork-sends-nothing"
  | "saved-file-unopenable"
  | "saved-file-differs"
  | "incomplete-read";

export type CheckTarget =
  | { kind: "layer"; layer: number }
  | { kind: "key"; layer: number; row: number; col: number }
  | { kind: "encoder"; layer: number; id: number }
  | { kind: "combo"; index: number }
  | { kind: "behavior"; behavior: BehaviorKind; slot: number };

export type KeyOrEncoderPlace =
  | { kind: "key"; layer: number; row: number; col: number }
  | { kind: "encoder"; layer: number; id: number };

export type FindingMeta =
  | { rule: "broken-reference"; owner: Ref; missing: Ref }
  | {
      rule: "unreachable-layer";
      layer: number;
      boundKeys: number;
      reason: "no-activator" | "unreachable-chain";
      defaultLayer: number;
    }
  | { rule: "transparent-on-default"; layer: number; row: number; col: number }
  | { rule: "key-empty-macro"; place: KeyOrEncoderPlace; macro: number }
  | { rule: "key-empty-morse"; place: KeyOrEncoderPlace; morse: number }
  | { rule: "key-empty-taphold"; place: KeyOrEncoderPlace; kind: "taphold" | "tap" }
  | { rule: "key-missing-profile"; place: KeyOrEncoderPlace; profile: number }
  | { rule: "key-vacant-layer"; place: KeyOrEncoderPlace; targetLayer: number }
  | { rule: "combo-incomplete"; combo: number; needs: "keys" | "action" }
  | { rule: "combo-unbound-trigger"; combo: number; unboundCount: number }
  | { rule: "combo-unreachable-layer"; combo: number; layers: number[] }
  | { rule: "combo-duplicate"; combo: number; twin: number }
  | {
      rule: "combo-empty-output";
      combo: number;
      reason: "empty-macro" | "empty-morse" | "empty-taphold";
      slot?: number;
    }
  | { rule: "unused-behavior"; behavior: BehaviorKind; slot: number; use: "unused" | "only-by-unused" }
  | { rule: "fork-unbound-trigger"; fork: number }
  | { rule: "fork-sends-nothing"; fork: number }
  | { rule: "saved-file-unopenable"; format: string; reason: string }
  | { rule: "saved-file-differs"; format: string; differences: readonly string[] }
  | { rule: "incomplete-read"; items: readonly string[] };

export interface LayoutFinding {
  id: string;
  rule: CheckRuleId;
  category: CheckCategory;
  severity: CheckSeverity;
  target: CheckTarget | null;
  title: string;
  explanation: string;
  details?: readonly string[];
  meta: FindingMeta;
}

export interface LayoutCheckCounts {
  total: number;
  error: number;
  warning: number;
  info: number;
}

export interface LayoutCheckReport {
  findings: LayoutFinding[];
  counts: LayoutCheckCounts;
}

export interface LayoutCheckInput {
  image: KeyboardImage;
  cols: number;
  /** Physical matrix positions on this board; matrix holes not listed here are skipped. */
  physicalKeys?: ReadonlyArray<{ row: number; col: number }>;
  /** How many tap-hold profile slots the keyboard supports; absent when unknown. */
  profileCount?: number;
  labels?: BehaviorLabels;
  incompleteReads?: readonly string[];
  /** Optional saved-file round-trip check (`config/saved-check.ts`). */
  savedCheck?: SavedCheck | null;
  savedFormat?: string;
}

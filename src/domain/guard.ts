// GLIDE4RMK Guard: what keeps a layout from being broken (ADR 0011). It
// compares a change before and after on the reference graph and reports only
// what the change itself breaks, so a layout that was already odd is never
// blamed on the next edit. Every key write passes it, in Live and in Draft;
// screens show its findings and never decide them.

import { buildGraph } from "./graph";
import type { Graph } from "./graph";
import { activators, attributedEdges, dangling, reachableLayers } from "./queries";
import type { Attributed } from "./queries";
import { layerSlotMapping, type LayerSlot } from "../model/layer-structure";
import { layerRef, refKey } from "./refs";
import type { Ref, RefKind } from "./refs";
import { keyActionIsBound } from "./sources";
import type { GraphSource } from "./sources";

/** stop: the change is not made. ask: it is made only after a yes. */
export type GuardTier = "stop" | "ask";

export type GuardRuleId = "broken-reference" | "unreachable-layer";

export interface GuardFinding {
  rule: GuardRuleId;
  tier: GuardTier;
  /** What the change breaks: the missing layer or slot, or the layer it cuts off. */
  subject: Ref;
  /** The places whose change causes it, in layout order. */
  places: Ref[];
}

/** One side of a change: the layout, and the layer the keyboard starts on. */
export interface GuardInput {
  source: GraphSource;
  defaultLayer: number;
  /** The layer slots, used or not, with their names: a change that moves layers
   *  is judged layer by layer, not slot by slot. Absent: no layer moves. */
  metadata?: readonly LayerSlot[];
}

interface Facts {
  source: GraphSource;
  graph: Graph;
  attributed: Attributed[];
  reachable: Set<number>;
  metadata?: readonly LayerSlot[];
}

/** Where each layer of `before` sits in `after`: matched by name when both
 *  sides name their layers, else each stays in its slot. A layer that is gone
 *  has no slot. */
function slotsAfter(before: Facts, after: Facts): (layer: number) => number | undefined {
  if (!before.metadata?.length || !after.metadata?.length) return (layer) => layer;
  const mapping = layerSlotMapping(before.metadata, after.metadata);
  return (layer) => (before.metadata![layer]?.occupied ? mapping.get(layer) : layer);
}

/** A place of `before` as `after` names it: a key or an encoder moves with its layer. */
function placeAfter(place: Ref, slot: (layer: number) => number | undefined): string {
  if (place.kind !== "cell" && place.kind !== "encoder") return refKey(place);
  const layer = slot(place.layer);
  return layer === undefined ? `gone:${refKey(place)}` : refKey({ ...place, layer });
}

interface GuardRule {
  tier: GuardTier;
  find(before: Facts, after: Facts): Omit<GuardFinding, "rule" | "tier">[];
}

/** What a broken reference is judged for. A tap-hold profile only past the
 *  keyboard's profile slots: an empty slot has no settled meaning in the
 *  firmware yet, a slot it does not have is no profile at all. */
const JUDGED_TARGETS = new Set<RefKind>(["layer", "macro", "morse", "combo", "fork"]);
const judged = (source: GraphSource, to: Ref): boolean =>
  JUDGED_TARGETS.has(to.kind) || (to.kind === "profile" && source.profileCount !== undefined && to.index >= source.profileCount);

const edgeKey = (from: Ref, to: Ref) => `${refKey(from)}>${refKey(to)}`;

/** Findings grouped by subject, the places of each kept in order without repeats. */
function bySubject(pairs: { subject: Ref; place: Ref }[]): Omit<GuardFinding, "rule" | "tier">[] {
  const groups = new Map<string, { subject: Ref; places: Map<string, Ref> }>();
  for (const { subject, place } of pairs) {
    const group = groups.get(refKey(subject)) ?? { subject, places: new Map() };
    group.places.set(refKey(place), place);
    groups.set(refKey(subject), group);
  }
  return [...groups.values()].map(({ subject, places }) => ({ subject, places: [...places.values()] }));
}

export const GUARD_RULES: Record<GuardRuleId, GuardRule> = {
  // A key, combo or fork pointing at a layer, macro or slot that does not exist.
  "broken-reference": {
    tier: "stop",
    find(before, after) {
      const known = new Set(dangling(before.graph).map((edge) => edgeKey(edge.from, edge.to)));
      return bySubject(
        dangling(after.graph)
          .filter((edge) => judged(after.source, edge.to) && !known.has(edgeKey(edge.from, edge.to)))
          .map((edge) => ({ subject: edge.to, place: edge.from })),
      );
    },
  },
  // A layer with keys on it that the keyboard could reach and now cannot. A
  // layer is followed to its slot after the change, so a move cuts nothing off.
  "unreachable-layer": {
    tier: "ask",
    find(before, after) {
      const ways = (facts: Facts, layer: number): Ref[] =>
        (activators(facts.attributed).get(layer) ?? []).map((entry) => entry.owner);
      const slot = slotsAfter(before, after);
      // A layer reached only through another one that is cut off is cut off
      // too; its own ways are still there, so it lists no places.
      return [...before.reachable]
        .flatMap((layer) => {
          const now = slot(layer);
          return now !== undefined && !after.reachable.has(now) && after.source.layers[now]?.some(keyActionIsBound) ? [[layer, now]] : [];
        })
        .sort(([, a], [, b]) => a - b)
        .map(([layer, now]) => {
          const left = new Set(ways(after, now).map(refKey));
          const places = ways(before, layer).filter((place) => !left.has(placeAfter(place, slot)));
          return { subject: layerRef(now), places: [...new Map(places.map((p) => [refKey(p), p])).values()] };
        });
    },
  },
};

function factsOf({ source, defaultLayer, metadata }: GuardInput): Facts {
  const graph = buildGraph(source);
  const attributed = attributedEdges(graph);
  return { source, graph, attributed, reachable: reachableLayers(attributed, defaultLayer), metadata };
}

/** What a change breaks that was not broken before, stops first. */
export function judgeChange(before: GuardInput, after: GuardInput): GuardFinding[] {
  const facts = [factsOf(before), factsOf(after)] as const;
  const findings = (Object.entries(GUARD_RULES) as [GuardRuleId, GuardRule][]).flatMap(([rule, { tier, find }]) =>
    find(...facts).map((found) => ({ rule, tier, ...found })),
  );
  return findings.sort((a, b) => (a.tier === b.tier ? 0 : a.tier === "stop" ? -1 : 1));
}

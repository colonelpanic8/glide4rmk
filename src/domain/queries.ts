// Questions asked of the reference graph. Each one is a plain function over a
// built graph, so the usage report, impact analysis and reachability all read
// the same facts instead of each walking the data its own way.

import type { Edge, Graph } from "./graph";
import { refKey, sameRef } from "./refs";
import type { Ref } from "./refs";

/** An edge together with whose it is: the place that holds the reference, and,
 *  when a tap pattern or a macro passed it on, that slot. A key bound to a tap
 *  pattern whose hold turns on layer 5 reaches layer 5 through the pattern; a
 *  key that runs a macro whose step runs another macro uses that one through
 *  the first. */
export interface Attributed {
  edge: Edge;
  owner: Ref;
  via: Ref | null;
  /** The layer the owner is scoped to, or null when it applies everywhere. */
  scope: number | null;
  /** Reached through a combo's or a fork's trigger: it refers, but never uses. */
  trigger: boolean;
}

/** Whether an edge hands the key to a slot whose own references then count
 *  for the owner: a tap pattern, a macro. */
const passesOn = (edge: Edge): boolean => edge.kind === "morse" || edge.kind === "invokes";

/** Every edge with its owner, in order: each owner's own edges, then, for each
 *  tap pattern or macro it refers to, that slot's edges attributed to the
 *  owner, and so on through the slots those name (each slot once per owner
 *  edge, so a macro that runs itself ends). */
export function attributedEdges(graph: Graph): Attributed[] {
  const out: Attributed[] = [];
  for (const owner of graph.owners) {
    const entry = (edge: Edge, via: Ref | null, trigger: boolean): Attributed => ({ edge, owner: owner.ref, via, scope: owner.scope, trigger });
    for (const edge of owner.edges) out.push(entry(edge, null, edge.trigger === true));
    for (const edge of owner.edges) {
      if (!passesOn(edge)) continue;
      const seen = new Set<string>();
      const queue = [edge.to];
      while (queue.length > 0) {
        const slot = queue.shift()!;
        if (seen.has(refKey(slot))) continue;
        seen.add(refKey(slot));
        for (const passed of graph.from(slot)) {
          out.push(entry(passed, slot, edge.trigger === true));
          if (passesOn(passed)) queue.push(passed.to);
        }
      }
    }
  }
  return out;
}

/** The layer an entry turns on: an activating edge to a layer that is
 *  performed. A combo's or a fork's trigger turns nothing on, since it is only
 *  matched against what a key does; its output does (ADR 0061). */
function layerTurnedOn(entry: Attributed): number | undefined {
  if (entry.trigger || entry.edge.kind !== "activates" || entry.edge.to.kind !== "layer") return undefined;
  return entry.edge.to.index;
}

/** What can turn each layer on, by layer index, in order of first mention. A
 *  layer nothing turns on has no entry; a trigger turns nothing on. */
export function activators(attributed: readonly Attributed[]): Map<number, Attributed[]> {
  const byLayer = new Map<number, Attributed[]>();
  for (const entry of attributed) {
    const layer = layerTurnedOn(entry);
    if (layer === undefined) continue;
    const list = byLayer.get(layer);
    if (list) list.push(entry);
    else byLayer.set(layer, [entry]);
  }
  return byLayer;
}

/** Layers that can be reached from a starting layer, through what turns a layer
 *  on (never a trigger). An owner scoped to a layer
 *  only helps once that layer is reached; one that applies everywhere (scope
 *  null) helps from every reached layer. */
export function reachableLayers(attributed: readonly Attributed[], start: number): Set<number> {
  const scoped = new Map<number | null, Set<number>>();
  for (const entry of attributed) {
    const layer = layerTurnedOn(entry);
    if (layer === undefined) continue;
    const set = scoped.get(entry.scope) ?? new Set<number>();
    set.add(layer);
    scoped.set(entry.scope, set);
  }
  const everywhere = [...(scoped.get(null) ?? [])];
  const reached = new Set<number>();
  const queue = [start];
  while (queue.length > 0) {
    const layer = queue.shift()!;
    if (reached.has(layer)) continue;
    reached.add(layer);
    for (const target of scoped.get(layer) ?? []) queue.push(target);
    for (const target of everywhere) queue.push(target);
  }
  return reached;
}

/** Everything that refers to a node, directly or through a morse slot. */
export function referencedBy(attributed: readonly Attributed[], target: Ref): Attributed[] {
  return attributed.filter((entry) => sameRef(entry.edge.to, target));
}

/** The references the owners themselves hold (not passed on through a slot)
 *  whose target is missing, in order. */
export function dangling(graph: Graph): Edge[] {
  const out: Edge[] = [];
  for (const owner of graph.owners) {
    for (const edge of owner.edges) if (!graph.has(edge.to)) out.push(edge);
  }
  return out;
}

/** How a behavior slot is used: by a place (a key, an encoder, a combo's or a
 *  fork's output, directly or through tap patterns and macros), only by tap
 *  patterns or macros nothing uses, or not at all. A trigger is no use. */
export type BehaviorUse = "used" | "only-by-unused" | "unused";

/** A behavior slot's use and the places that use it (each through the slots it passed). */
export interface SlotUse {
  slot: Ref;
  use: BehaviorUse;
  sites: Attributed[];
}

/** How every behavior slot that exists is used, by `refKey` (`macro:3`). Forks
 *  apply everywhere, so they are used and have no sites. The one answer the
 *  usage report, the library and deleting the unused all read. */
export function slotUses(graph: Graph, attributed: readonly Attributed[] = attributedEdges(graph)): Map<string, SlotUse> {
  const sites = new Map<string, Attributed[]>();
  for (const entry of attributed) {
    if (entry.trigger) continue;
    const key = refKey(entry.edge.to);
    const list = sites.get(key);
    if (list) list.push(entry);
    else sites.set(key, [entry]);
  }
  const named = new Set(graph.indirect.flatMap((slot) => graph.from(slot).filter((edge) => !sameRef(edge.to, slot)).map((edge) => refKey(edge.to))));
  const uses = new Map<string, SlotUse>();
  for (const slot of graph.behaviorSlots) {
    const key = refKey(slot);
    const own = slot.kind === "fork" ? [] : (sites.get(key) ?? []);
    const use: BehaviorUse = slot.kind === "fork" || own.length > 0 ? "used" : named.has(key) ? "only-by-unused" : "unused";
    uses.set(key, { slot, use, sites: own });
  }
  return uses;
}

// The edge table: one row per place a reference can live. Each row says how to
// find the places of that kind and which references each one holds. Everything
// that asks "what refers to what" (the usage report, impact of deleting a
// layer, reachability) reads the graph built from these rows, so a new place a
// reference can live is one new row here and nowhere else.
//
// This is the one file in the domain layer that knows the shape of the
// protocol's actions; the rest of the layer is free of it, and a test keeps it
// that way. When the domain gets types of its own, this file is what changes.

import type { Action, ComboDefinition, EncoderAction, Fork, KeyAction, MacroOp, Morse } from "../vendor/rynk-wasm/rynk_wasm";
import { comboIsEmpty, comboLayers } from "../model/combos";
import { DEFAULT_TAP_HOLD_PROFILE } from "../model/morse";
import { forkIsEmpty } from "../model/slots";
import { cellRef, encoderRef, layerRef, slotRef } from "./refs";
import type { EdgeKind, Ref } from "./refs";

/** What the graph is built from: the keymap and every slot table. */
export interface GraphSource {
  layers: KeyAction[][];
  cols: number;
  combos: ComboDefinition[];
  morse: Morse[];
  forks: Fork[];
  /** How many macros exist. */
  macroCount: number;
  /** The actions each macro's steps send (tap, press, release), by slot; a
   *  macro that runs another refers to it. Absent: macros refer to nothing. */
  macroActions?: readonly (readonly Action[])[];
  /** Each layer's encoders, by encoder id. Absent: no encoders. */
  encoders?: readonly (readonly EncoderAction[])[];
  /** The tap-hold profile slots that hold a profile. */
  profileSlots: number[];
  /** How many profile slots the keyboard has; absent when that is not known. */
  profileCount?: number;
}

export interface Reference {
  kind: EdgeKind;
  to: Ref;
  /** A combo's or a fork's trigger: matched against what a key does, never
   *  performed, so it is no use of what it names and turns no layer on (it
   *  still refers to it, so a missing target is still a broken reference;
   *  ADR 0053, 0061). What turns a layer on is the combo's or fork's output. */
  trigger?: boolean;
}

/** The action variants that carry a layer, one row each. This is the single
 *  place that knows which variants do, for both reading a reference (the graph)
 *  and rewriting it (moving or deleting a layer). */
interface LayerVariant {
  /** The variant's key, as the wire format names it. */
  tag: string;
  kind: "activates" | "deactivates";
  /** Where the layer sits in the payload: the value itself, or the first
   *  element of a pair (the second is something else, such as a modifier). */
  shape: "value" | "pair";
}

const LAYER_VARIANTS: LayerVariant[] = [
  { tag: "LayerOn", kind: "activates", shape: "value" },
  { tag: "LayerOnWithModifier", kind: "activates", shape: "pair" },
  { tag: "LayerOff", kind: "deactivates", shape: "value" },
  { tag: "LayerToggle", kind: "activates", shape: "value" },
  { tag: "LayerToggleOnly", kind: "activates", shape: "value" },
  { tag: "DefaultLayer", kind: "activates", shape: "value" },
  { tag: "PersistentDefaultLayer", kind: "activates", shape: "value" },
  { tag: "OneShotLayer", kind: "activates", shape: "value" },
];

function layerOfAction(action: Action): { variant: LayerVariant; layer: number } | undefined {
  if (typeof action === "string") return undefined;
  const payload = action as Record<string, unknown>;
  for (const variant of LAYER_VARIANTS) {
    if (!(variant.tag in payload)) continue;
    const value = payload[variant.tag];
    return { variant, layer: variant.shape === "pair" ? (value as [number, unknown])[0] : (value as number) };
  }
  return undefined;
}

/** Whether a key binding does something: not empty (No) and not falling
 *  through to the layer below (Transparent). */
export function keyActionIsBound(keyAction: KeyAction): boolean {
  if (keyAction === "No" || keyAction === "Transparent") return false;
  return !(typeof keyAction === "object" && "Single" in keyAction && keyAction.Single === "No");
}

/** References held by one action, in the order they appear. */
export function actionReferences(action: Action): Reference[] {
  const carried = layerOfAction(action);
  if (carried) return [{ kind: carried.variant.kind, to: layerRef(carried.layer) }];
  if (typeof action !== "string" && "TriggerMacro" in action) {
    return [{ kind: "invokes", to: slotRef("macro", action.TriggerMacro) }];
  }
  return [];
}

/** The same action with every layer it carries passed through `change`; an
 *  action that carries none comes back as it was. */
export function mapActionLayers(action: Action, change: (layer: number) => number): Action {
  const carried = layerOfAction(action);
  if (!carried) return action;
  const { variant, layer } = carried;
  const changed = change(layer);
  const payload = action as Record<string, unknown>;
  const value = variant.shape === "pair" ? [changed, (payload[variant.tag] as unknown[])[1]] : changed;
  return { [variant.tag]: value } as Action;
}

/** Where, within a key binding, a layer was found: a tap-hold's two actions
 *  are told apart so a caller can say which one. */
export type LayerPart = "tap" | "hold";

/** References held by one key binding, in the order they appear. */
export function keyActionReferences(keyAction: KeyAction): Reference[] {
  if (typeof keyAction === "string") return [];
  if ("Single" in keyAction) return actionReferences(keyAction.Single);
  if ("Tap" in keyAction) return actionReferences(keyAction.Tap);
  if ("TapHold" in keyAction) {
    const [tap, hold, profile] = keyAction.TapHold;
    const refs = [...actionReferences(tap), ...actionReferences(hold)];
    if (profile !== DEFAULT_TAP_HOLD_PROFILE) refs.push({ kind: "profile", to: slotRef("profile", profile) });
    return refs;
  }
  if ("Morse" in keyAction) return [{ kind: "morse", to: slotRef("morse", keyAction.Morse) }];
  if ("LayerModTap" in keyAction) return [activates(keyAction.LayerModTap[0])];
  return [];
}

/** The same key binding with every layer it carries passed through `change`,
 *  in the order the layers appear (a tap-hold's tap, then its hold). */
export function mapKeyActionLayers(
  keyAction: KeyAction,
  change: (layer: number, part: LayerPart | undefined) => number,
): KeyAction {
  if (typeof keyAction === "string") return keyAction;
  if ("Single" in keyAction) return { Single: mapActionLayers(keyAction.Single, (l) => change(l, undefined)) };
  if ("Tap" in keyAction) return { Tap: mapActionLayers(keyAction.Tap, (l) => change(l, undefined)) };
  if ("TapHold" in keyAction) {
    const [tap, hold, profile] = keyAction.TapHold;
    const mappedTap = mapActionLayers(tap, (l) => change(l, "tap"));
    const mappedHold = mapActionLayers(hold, (l) => change(l, "hold"));
    return { TapHold: [mappedTap, mappedHold, profile] };
  }
  if ("LayerModTap" in keyAction) {
    const [layer, modifier, key] = keyAction.LayerModTap;
    return { LayerModTap: [change(layer, undefined), modifier, key] };
  }
  return keyAction;
}

/** A slot a binding can name: a macro it runs, a tap pattern it hands over
 *  to, a tap-hold profile it uses. */
export type SlotRefKind = "macro" | "morse" | "profile";

/** Gives the slot a reference should name instead; the same index keeps it. */
export type SlotChange = (kind: SlotRefKind, index: number) => number;

/** The same action with the macro it runs passed through `change`. */
export function mapActionSlots(action: Action, change: SlotChange): Action {
  if (typeof action === "string" || !("TriggerMacro" in action)) return action;
  return { TriggerMacro: change("macro", action.TriggerMacro) };
}

/** The same key binding with every slot it names passed through `change`:
 *  the macros its actions run, its tap pattern, its tap-hold profile (the
 *  default profile is no slot, so it stays). */
export function mapKeyActionSlots(keyAction: KeyAction, change: SlotChange): KeyAction {
  if (typeof keyAction === "string") return keyAction;
  if ("Single" in keyAction) return { Single: mapActionSlots(keyAction.Single, change) };
  if ("Tap" in keyAction) return { Tap: mapActionSlots(keyAction.Tap, change) };
  if ("TapHold" in keyAction) {
    const [tap, hold, profile] = keyAction.TapHold;
    const mappedProfile = profile === DEFAULT_TAP_HOLD_PROFILE ? profile : change("profile", profile);
    return { TapHold: [mapActionSlots(tap, change), mapActionSlots(hold, change), mappedProfile] };
  }
  if ("Morse" in keyAction) return { Morse: change("morse", keyAction.Morse) };
  return keyAction;
}

/** A tap pattern with the macros its actions run passed through `change`. */
export function mapMorseSlots(morse: Morse, change: SlotChange): Morse {
  return { ...morse, actions: morse.actions.map(([pattern, action]) => [pattern, mapActionSlots(action, change)]) };
}

/** A fork with the slots its trigger and outputs name passed through `change`. */
export function mapForkSlots(fork: Fork, change: SlotChange): Fork {
  return {
    ...fork,
    trigger: mapKeyActionSlots(fork.trigger, change),
    negative_output: mapKeyActionSlots(fork.negative_output, change),
    positive_output: mapKeyActionSlots(fork.positive_output, change),
  };
}

/** A macro with the macros its steps run passed through `change`. */
export function mapMacroSlots(ops: readonly MacroOp[], change: SlotChange): MacroOp[] {
  return ops.map((op) => {
    if (typeof op === "string") return op;
    if ("Tap" in op) return { Tap: mapActionSlots(op.Tap, change) };
    if ("Press" in op) return { Press: mapActionSlots(op.Press, change) };
    if ("Release" in op) return { Release: mapActionSlots(op.Release, change) };
    return op;
  });
}

function activates(layer: number): Reference {
  return { kind: "activates", to: layerRef(layer) };
}

/** A place that holds references: the node itself, the layer it is scoped to
 *  (null when it applies everywhere), and what it refers to. */
export interface Owner {
  ref: Ref;
  scope: number | null;
  references: Reference[];
  /** True for a slot whose references count for whoever refers to the slot
   *  (a morse slot's actions), not as places in their own right. */
  indirect?: boolean;
}

/** One row of the edge table. */
export interface EdgeSource {
  /** What kind of place this row finds. */
  holds: string;
  owners(source: GraphSource): Owner[];
}

/** A combo limited to layers refers to each, so none can go away under it. */
function scopeReferences(combo: ComboDefinition): Reference[] {
  return (comboLayers(combo) ?? []).map((layer) => ({ kind: "scopes", to: layerRef(layer) }));
}

/** The one layer a combo is limited to; null when it works on several or every layer. */
function comboScope(combo: ComboDefinition): number | null {
  const layers = comboLayers(combo);
  return layers?.length === 1 ? layers[0] : null;
}

/** A combo's references: its trigger actions' (marked as triggers), then its output's. */
function comboReferences(combo: ComboDefinition): Reference[] {
  const triggers = "Actions" in combo ? combo.Actions.actions.flatMap(triggerReferences) : [];
  const output = "Actions" in combo ? combo.Actions.output : combo.Positions.output;
  return [...triggers, ...keyActionReferences(output)];
}

/** References a trigger holds: matched, never performed. */
function triggerReferences(keyAction: KeyAction): Reference[] {
  return keyActionReferences(keyAction).map((reference) => ({ ...reference, trigger: true }));
}

/** References a macro's steps hold, in order. */
function macroReferences(actions: readonly Action[]): Reference[] {
  return actions.flatMap(actionReferences);
}

export const EDGE_SOURCES: EdgeSource[] = [
  {
    holds: "keymap cell",
    owners: (source) =>
      source.layers.flatMap((cells, layer) =>
        cells.map((keyAction, offset) => ({
          ref: cellRef(layer, offset),
          scope: layer,
          references: keyActionReferences(keyAction),
        })),
      ),
  },
  {
    holds: "encoder",
    owners: (source) =>
      (source.encoders ?? []).flatMap((encoders, layer) =>
        encoders.map((encoder, id) => ({
          ref: encoderRef(layer, id),
          scope: layer,
          references: [encoder.clockwise, encoder.counter_clockwise].flatMap(keyActionReferences),
        })),
      ),
  },
  {
    holds: "combo",
    owners: (source) =>
      source.combos.flatMap((combo, index) =>
        comboIsEmpty(combo)
          ? []
          : [
              {
                ref: slotRef("combo", index),
                scope: comboScope(combo),
                references: [...comboReferences(combo), ...scopeReferences(combo)],
              },
            ],
      ),
  },
  {
    holds: "fork",
    owners: (source) =>
      source.forks.flatMap((fork, index) =>
        forkIsEmpty(fork)
          ? []
          : [
              {
                ref: slotRef("fork", index),
                scope: null,
                references: [...triggerReferences(fork.trigger), ...[fork.negative_output, fork.positive_output].flatMap(keyActionReferences)],
              },
            ],
      ),
  },
  {
    holds: "morse slot action",
    owners: (source) =>
      source.morse.map((slot, index) => ({
        ref: slotRef("morse", index),
        scope: null,
        references: slot.actions.flatMap(([, action]) => actionReferences(action)),
        indirect: true,
      })),
  },
  {
    holds: "macro step",
    owners: (source) =>
      (source.macroActions ?? []).map((actions, index) => ({
        ref: slotRef("macro", index),
        scope: null,
        references: macroReferences(actions),
        indirect: true,
      })),
  },
];

// Key, encoder, and combo binding checks for `workbench/layout-check.ts` (todo 31):
// finds keys that send nothing (transparent on default layer, empty macro/morse,
// empty tap-hold/tap, unconfigured profile slot, vacant layer target) and combo
// issues (incomplete, unbound triggers, unreachable layers, duplicates, empty output).

import type { ComboDefinition, KeyAction, Morse } from "../vendor/rynk-wasm/rynk_wasm";
import { keyActionIsBound, keyActionReferences } from "../domain";
import { comboIsEmpty, comboLayers, comboNeeds, comboOutput, comboTwins } from "../model/combos";
import { isSendStep, type DecodedMacro } from "../model/macros";
import { DEFAULT_TAP_HOLD_PROFILE } from "../model/morse";
import { morseIsEmpty } from "../model/slots";
import type { LayerMetadata } from "../session/types";
import type { KeyboardImage } from "../sync/image";
import type { UsageReport } from "./usage";
import type { CheckTarget, KeyOrEncoderPlace, LayoutFinding } from "./layout-check-types";

/** Whether a macro's steps send no key, character, or action. */
export function macroSendsNothing(macro: DecodedMacro): boolean {
  return !macro.steps.some(
    (step) => (step.kind === "text" && step.text.length > 0) || (isSendStep(step) && step.action !== "No"),
  );
}

/** Whether a morse slot has no actions or only "No" actions. */
export function morseSendsNothing(morse: Morse): boolean {
  return morseIsEmpty(morse) || morse.actions.every(([, action]) => action === "No");
}

function emptyTapHoldKind(action: KeyAction): "taphold" | "tap" | null {
  if (typeof action === "string") return null;
  if ("Tap" in action && action.Tap === "No") return "tap";
  if ("TapHold" in action && action.TapHold[0] === "No" && action.TapHold[1] === "No") return "taphold";
  return null;
}

export function keyActionSendsNothing(
  action: KeyAction,
  macros: readonly DecodedMacro[],
  morse: readonly Morse[],
): { reason: "empty-macro" | "empty-morse" | "empty-taphold"; slot?: number } | null {
  if (emptyTapHoldKind(action) !== null) return { reason: "empty-taphold" };
  if (typeof action !== "string" && "Morse" in action) {
    const slot = morse[action.Morse];
    if (slot && morseSendsNothing(slot)) return { reason: "empty-morse", slot: action.Morse };
  }
  const macroRef = keyActionReferences(action).find((ref) => ref.kind === "invokes");
  if (macroRef && macroRef.to.kind === "macro") {
    const decoded = macros[macroRef.to.index];
    if (decoded && macroSendsNothing(decoded)) return { reason: "empty-macro", slot: macroRef.to.index };
  }
  return null;
}

export function forkOutputEmpty(action: KeyAction, macros: readonly DecodedMacro[], morse: readonly Morse[]): boolean {
  if (!keyActionIsBound(action)) return true;
  return keyActionSendsNothing(action, macros, morse) !== null;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function placeId(place: KeyOrEncoderPlace): string {
  return place.kind === "key" ? `${place.layer}:${place.row}:${place.col}` : `enc:${place.layer}:${place.id}`;
}

function placeTarget(place: KeyOrEncoderPlace): CheckTarget {
  return place.kind === "key"
    ? { kind: "key", layer: place.layer, row: place.row, col: place.col }
    : { kind: "encoder", layer: place.layer, id: place.id };
}

function placeText(place: KeyOrEncoderPlace, layerName: (layer: number) => string): string {
  return place.kind === "key"
    ? `${layerName(place.layer)} · r${place.row}c${place.col}`
    : `${layerName(place.layer)} · encoder ${place.id}`;
}

export interface KeyCheckContext {
  image: KeyboardImage;
  cols: number;
  metadata: readonly LayerMetadata[] | null;
  decodedMacros: readonly DecodedMacro[];
  profileSlots: ReadonlySet<number>;
  profileCount?: number;
  occupied: (layer: number) => boolean;
  isPhysical: (row: number, col: number) => boolean;
  layerName: (layer: number) => string;
  addFinding: (finding: LayoutFinding) => void;
}

/** Checks every key and encoder on occupied layers for bindings that send nothing. */
export function checkKeyBindings(ctx: KeyCheckContext): void {
  const { image, cols, metadata, decodedMacros, profileSlots, profileCount, occupied, isPhysical, layerName, addFinding } = ctx;

  const inspectAction = (place: KeyOrEncoderPlace, action: KeyAction) => {
    const emptyKind = emptyTapHoldKind(action);
    if (emptyKind) {
      addFinding({
        id: `key-empty-taphold:${placeId(place)}`,
        rule: "key-empty-taphold",
        category: "keys",
        severity: "warning",
        target: placeTarget(place),
        title: `${placeText(place, layerName)} sends nothing`,
        explanation:
          emptyKind === "taphold"
            ? "Both the tap and hold actions are empty."
            : "This tap binding has no action set.",
        meta: { rule: "key-empty-taphold", place, kind: emptyKind },
      });
    }

    const seenMacro = new Set<number>();
    const seenProfile = new Set<number>();
    const seenVacantLayer = new Set<number>();

    for (const ref of keyActionReferences(action)) {
      if (ref.kind === "invokes" && ref.to.kind === "macro") {
        const index = ref.to.index;
        if (index < decodedMacros.length && !seenMacro.has(index) && macroSendsNothing(decodedMacros[index])) {
          seenMacro.add(index);
          addFinding({
            id: `key-empty-macro:${placeId(place)}:${index}`,
            rule: "key-empty-macro",
            category: "keys",
            severity: "warning",
            target: placeTarget(place),
            title: `${placeText(place, layerName)} runs empty Macro ${index}`,
            explanation: `Macro ${index} has no steps that send a key, so pressing this key sends nothing.`,
            meta: { rule: "key-empty-macro", place, macro: index },
          });
        }
      } else if (ref.kind === "morse" && ref.to.kind === "morse") {
        const index = ref.to.index;
        if (index < image.morse.length && morseSendsNothing(image.morse[index])) {
          addFinding({
            id: `key-empty-morse:${placeId(place)}:${index}`,
            rule: "key-empty-morse",
            category: "keys",
            severity: "warning",
            target: placeTarget(place),
            title: `${placeText(place, layerName)} uses empty Morse ${index}`,
            explanation: `Morse ${index} has no actions, so pressing this key sends nothing.`,
            meta: { rule: "key-empty-morse", place, morse: index },
          });
        }
      } else if (ref.kind === "profile" && ref.to.kind === "profile") {
        const index = ref.to.index;
        if (
          index !== DEFAULT_TAP_HOLD_PROFILE &&
          !profileSlots.has(index) &&
          (profileCount === undefined || index < profileCount) &&
          !seenProfile.has(index)
        ) {
          seenProfile.add(index);
          addFinding({
            id: `key-missing-profile:${placeId(place)}:${index}`,
            rule: "key-missing-profile",
            category: "keys",
            severity: "warning",
            target: placeTarget(place),
            title: `${placeText(place, layerName)} uses empty Profile ${index}`,
            explanation: `Profile slot ${index} holds no profile, so this key falls back to the keyboard default timing.`,
            meta: { rule: "key-missing-profile", place, profile: index },
          });
        }
      } else if (ref.kind === "activates" && ref.to.kind === "layer") {
        const targetLayer = ref.to.index;
        if (
          metadata &&
          targetLayer >= 0 &&
          targetLayer < image.layers.length &&
          !metadata[targetLayer]?.occupied &&
          !seenVacantLayer.has(targetLayer)
        ) {
          seenVacantLayer.add(targetLayer);
          addFinding({
            id: `key-vacant-layer:${placeId(place)}:${targetLayer}`,
            rule: "key-vacant-layer",
            category: "keys",
            severity: "warning",
            target: placeTarget(place),
            title: `${placeText(place, layerName)} turns on empty Layer ${targetLayer}`,
            explanation: `Layer ${targetLayer} is an unused layer slot with no keys.`,
            meta: { rule: "key-vacant-layer", place, targetLayer },
          });
        }
      }
    }
  };

  image.layers.forEach((cells, layer) => {
    if (!occupied(layer)) return;
    cells.forEach((action, offset) => {
      const row = Math.floor(offset / cols);
      const col = offset % cols;
      if (!isPhysical(row, col)) return;
      if (layer === image.defaultLayer && action === "Transparent") {
        addFinding({
          id: `transparent-on-default:${layer}:${row}:${col}`,
          rule: "transparent-on-default",
          category: "keys",
          severity: "warning",
          target: { kind: "key", layer, row, col },
          title: `${placeText({ kind: "key", layer, row, col }, layerName)} is transparent on the default layer`,
          explanation: `There is no layer below ${layerName(layer)}, so a transparent key here sends nothing.`,
          meta: { rule: "transparent-on-default", layer, row, col },
        });
        return;
      }
      if (keyActionIsBound(action)) inspectAction({ kind: "key", layer, row, col }, action);
    });
    (image.encoders[layer] ?? []).forEach((encoder, id) => {
      for (const action of [encoder.clockwise, encoder.counter_clockwise]) {
        if (keyActionIsBound(action)) inspectAction({ kind: "encoder", layer, id }, action);
      }
    });
  });
}

/** Checks every non-empty combo for incomplete, unbound, unreachable, duplicate, or empty output issues. */
export function checkComboBindings(
  image: KeyboardImage,
  usage: UsageReport,
  decodedMacros: readonly DecodedMacro[],
  layerName: (layer: number) => string,
  addFinding: (finding: LayoutFinding) => void,
): void {
  const reachable = new Set(usage.layers.filter((l) => l.reachable).map((l) => l.layer));
  const seenTwinPairs = new Set<string>();

  image.combos.forEach((combo: ComboDefinition, index: number) => {
    if (comboIsEmpty(combo)) return;
    const needs = comboNeeds(combo);
    if (needs) {
      addFinding({
        id: `combo-incomplete:${index}:${needs}`,
        rule: "combo-incomplete",
        category: "combos",
        severity: "warning",
        target: { kind: "combo", index },
        title: needs === "keys" ? `Combo ${index} needs at least 2 trigger keys` : `Combo ${index} has no output action`,
        explanation:
          needs === "keys"
            ? "A combo needs at least two trigger keys before it can fire."
            : "Pressing this combo's keys sends nothing until you pick an action.",
        meta: { rule: "combo-incomplete", combo: index, needs },
      });
    }
    const comboUsage = usage.combos[index];
    if (comboUsage && comboUsage.unboundTriggers > 0) {
      addFinding({
        id: `combo-unbound-trigger:${index}`,
        rule: "combo-unbound-trigger",
        category: "combos",
        severity: "warning",
        target: { kind: "combo", index },
        title: `Combo ${index} has ${plural(comboUsage.unboundTriggers, "trigger")} not bound on any layer`,
        explanation: "Every trigger action must appear on a key for this combo to fire.",
        meta: { rule: "combo-unbound-trigger", combo: index, unboundCount: comboUsage.unboundTriggers },
      });
    }
    const scoped = comboLayers(combo)?.filter((one) => one < image.layers.length);
    if (scoped !== undefined && scoped.length > 0 && !scoped.some((one) => reachable.has(one))) {
      addFinding({
        id: `combo-unreachable-layer:${index}`,
        rule: "combo-unreachable-layer",
        category: "combos",
        severity: "warning",
        target: { kind: "combo", index },
        title: `Combo ${index} only works on unreachable ${scoped.map(layerName).join(", ")}`,
        explanation: "None of the layers this combo is limited to can be reached from the default layer.",
        meta: { rule: "combo-unreachable-layer", combo: index, layers: scoped },
      });
    }
    if (needs !== "keys") {
      for (const twin of comboTwins(image.combos, index)) {
        const a = Math.min(index, twin);
        const b = Math.max(index, twin);
        const pairKey = `${a}:${b}`;
        if (seenTwinPairs.has(pairKey)) continue;
        seenTwinPairs.add(pairKey);
        addFinding({
          id: `combo-duplicate:${pairKey}`,
          rule: "combo-duplicate",
          category: "combos",
          severity: "warning",
          target: { kind: "combo", index: b },
          title: `Combo ${b} uses the same keys as Combo ${a}`,
          explanation: `Both combos share the same triggers on overlapping layers, so Combo ${b} may be shadowed.`,
          meta: { rule: "combo-duplicate", combo: b, twin: a },
        });
      }
    }
    const output = comboOutput(combo);
    if (keyActionIsBound(output)) {
      const empty = keyActionSendsNothing(output, decodedMacros, image.morse);
      if (empty) {
        addFinding({
          id: `combo-empty-output:${index}`,
          rule: "combo-empty-output",
          category: "combos",
          severity: "warning",
          target: { kind: "combo", index },
          title: `Combo ${index}'s output sends nothing`,
          explanation: "This combo triggers an empty behavior, so firing it sends nothing.",
          meta: { rule: "combo-empty-output", combo: index, reason: empty.reason, slot: empty.slot },
        });
      }
    }
  });
}

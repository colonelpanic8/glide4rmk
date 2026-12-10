// The workbench reducer: every change to the open workbench is an action, and
// topic events and read-backs from the keyboard arrive here too. This
// file has keys, key history, Draft, encoders, layers and topics; lighting and
// settings have their own parts (reduce-lighting.ts, reduce-settings.ts).

import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import type { WorkbenchAction, WorkbenchState } from "../model/workbench-state";
import { selectionWith } from "../model/key-selection";
import { busyOf, withBusy } from "../model/busy-state";
import { withDevice, type DeviceReports } from "../model/device-state";
import { draftEditCount } from "./draft/selectors";
import { sameValue } from "../model/deep-equal";
import { applyPatch, itemKey, patchBetween, valueAt, withValues, type SyncItem } from "../sync";
import { recordStep, travel } from "./draft/history";
import { atBase, withBase, withBasisInUse, withRead, withStored, withWant } from "./draft/base";
import { labelsFor } from "./labels";
import { notesOf, withNotes } from "./notes";
import { isLightingAction, reduceLighting } from "./reduce-lighting";
import { isSettingsAction, reduceSettings } from "./reduce-settings";

function setLayerKey(
  layers: KeyAction[][],
  cols: number,
  layer: number,
  row: number,
  col: number,
  action: KeyAction,
): KeyAction[][] {
  const next = layers.slice();
  const arr = next[layer].slice();
  arr[row * cols + col] = action;
  next[layer] = arr;
  return next;
}

/** Where the layer on show went in a rewrite (`order`: destination → source slot). */
function movedLayer(layer: number, order: readonly number[]): number {
  const moved = order.findIndex((source) => source === layer);
  return moved >= 0 ? moved : Math.min(layer, order.length - 1);
}

/** Pointing read back after its write: the keyboard holds it, so the base
 *  takes it from what you want (ADR 0018); anything else drafted stays in the draft. */
function withLiveBase(state: WorkbenchState, items: readonly SyncItem[]): WorkbenchState {
  const want = state.want;
  const held = items.filter((item) => valueAt(state.base, item) !== undefined);
  return { ...state, base: withValues(state.base, held.map((item) => ({ item, value: valueAt(want, item) }))) };
}

/** Edits: each changes what you want and is one step of the history (ADR 0018).
 *  Reads change it too, by following the keyboard, and are no step. */
const COMMITS = new Set<WorkbenchAction["type"]>([
  "keyStage", "encoderStage", "slotStage", "wantSet", "commit", "notesSet", "paint", "erase", "draftReset",
  "conditionalDraft", "conditionalDraftReset", "pointingDraftSet", "pointingDraftReset", "batchDiscard",
  "lightingStateSet",
]);

function withStep(before: WorkbenchState, after: WorkbenchState, join: boolean): WorkbenchState {
  const changes = patchBetween(before.want, after.want);
  const notes =
    sameValue(notesOf(before), notesOf(after)) ? undefined : { before: notesOf(before), after: notesOf(after) };
  const history = recordStep(after.history, changes, join, notes);
  // An edit: what the last send left behind may be tried again.
  const batchError = changes.length > 0 ? null : busyOf(after).batchError;
  if (history === after.history && batchError === busyOf(after).batchError) return after;
  return withBusy({ ...after, history }, { batchError });
}

export function makeWorkbenchReducer(cols: number) {
  const reduce = (state: WorkbenchState, act: WorkbenchAction): WorkbenchState => {
    if (isLightingAction(act)) return reduceLighting(state, act);
    if (isSettingsAction(act)) return reduceSettings(state, act);
    return reduceRest(state, act);
  };
  return function reducer(state: WorkbenchState, act: WorkbenchAction): WorkbenchState {
    let next = reduce(state, act);
    if (next === state) return state;
    if (act.type === "pointingReloaded") next = withLiveBase(next, [{ kind: "pointing" }]);
    const join = act.type === "commit" && act.join === true;
    if (COMMITS.has(act.type) || join) next = withStep(state, next, join);
    return withBasisInUse(next);
  };

  function reduceRest(state: WorkbenchState, act: WorkbenchAction): WorkbenchState {
    switch (act.type) {
      case "mode":
        return { ...state, mode: act.mode, selection: null, hoverLeds: null };
      case "uiLayer":
        return { ...state, uiLayer: act.layer };
      case "select":
        return { ...state, selection: act.selection };
      case "selectKeys":
        return { ...state, selection: selectionWith(state.selection, act.keys, act.how) };
      case "historyTravel": {
        const moved = travel(state.history, act.direction);
        if (!moved) return state;
        const notes = moved.step.notes?.[act.direction === "undo" ? "before" : "after"] ?? {};
        return { ...withNotes(withWant(state, applyPatch(state.want, moved.patch)), notes), history: moved.history };
      }
      case "historyStroke":
        return { ...state, history: { ...state.history, stroke: act.open ? "open" : "none" } };
      case "batchMode": {
        // Leaving Draft needs the drafted keys, encoders and slots sent or
        // discarded, never silently written or dropped.
        if (!act.enabled && draftEditCount(state) > 0) return state;
        return withBusy({ ...state, batchMode: act.enabled }, { batchError: null });
      }
      case "keyStage":
        return withWant(state, { ...state.want, layers: setLayerKey(state.want.layers, cols, act.layer, act.row, act.col, act.action) });
      case "encoderStage":
        return withWant(state, withValues(state.want, [{ item: { kind: "encoder", layer: act.layer, id: act.id }, value: act.action }]));
      case "slotStage":
        return withWant(state, withValues(state.want, [{ item: { kind: "slot", table: act.kind, index: act.index }, value: act.value }]));
      case "batchDiscard":
        return withBusy(atBase(state), { batchError: null });
      case "wantSet":
        return withWant(state, withValues(state.want, act.values));
      case "notesLoaded": {
        const { labels } = act.notes;
        return withNotes(state, labels ? { ...act.notes, labels: labelsFor(labels, state.want) } : act.notes);
      }
      case "notesSet":
        return withNotes(state, act.notes);
      case "commit": {
        const next = withNotes(withWant(state, act.image), act.notes ?? {});
        return act.layerOrder ? { ...next, uiLayer: movedLayer(state.uiLayer, act.layerOrder), selection: null } : next;
      }
      case "draftStored":
        return withBase(state, act.image, act.wrote);
      case "draftRestore": {
        const restored = new Set(act.patch.map(({ item }) => itemKey(item)));
        const basedOn = [
          ...state.basedOn.filter(({ item }) => !restored.has(itemKey(item))),
          ...act.patch.filter(({ before }) => before !== undefined).map(({ item, before }) => ({ item, value: before })),
        ];
        return withWant({ ...state, basedOn }, applyPatch(state.want, act.patch, "after"));
      }
      case "batchApplyStart":
        return withBusy(state, { batchBusy: true, batchError: null, sendProgress: null });
      case "sendProgress":
        return withBusy(state, { sendProgress: act.progress });
      case "batchApplyDone":
        return withBusy(state, { batchBusy: false, batchError: act.error, sendProgress: null });
      case "encoderLoaded":
        return withStored(state, [{ item: { kind: "encoder", layer: act.layer, id: act.id }, value: act.action }]);
      case "layerOperationStart":
        return withBusy({ ...state, selection: null }, { layerBusy: true, layerError: null });
      case "layerOperationError":
        return withBusy(state, { layerBusy: false, layerError: act.message });
      case "layerOperationDone":
        return withBusy(state, { layerBusy: false, layerError: null });
      case "topicLayers":
        return withDevice(withRead(state, { defaultLayer: act.defaultLayer }), {
          activeLayers: act.activeLayers,
          layerStateComplete: act.complete,
          currentLayer: Math.max(act.defaultLayer, ...act.activeLayers),
        });
      case "topicBattery":
        return withDevice(state, { battery: act.battery });
      case "topicConnection":
        return withDevice(state, { connection: act.connection });
      case "topicLedIndicator":
        return withDevice(state, { ledIndicator: act.indicator });
      case "topicModifier":
        return withDevice(state, { modifierState: act.modifiers });
      case "otherHalfChecked":
        return withDevice(state, { otherHalf: act.otherHalf });
      case "deviceStateRefreshed": {
        const next: Partial<DeviceReports> = {};
        if (act.maintenanceMode !== undefined && !sameValue(state.device.maintenanceMode, act.maintenanceMode)) {
          next.maintenanceMode = act.maintenanceMode;
        }
        if (act.splitTransport !== undefined && !sameValue(state.device.splitTransport, act.splitTransport)) {
          next.splitTransport = act.splitTransport;
        }
        return Object.keys(next).length > 0 ? withDevice(state, next) : state;
      }
      default:
        return state;
    }
  }
}

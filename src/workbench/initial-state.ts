// The workbench as it opens: everything the connect snapshot read, with
// nothing drafted, selected or in flight: what you want is what it holds.

import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";
import { normalizePointingConfig } from "../model/pointing";
import { cellsToRecord } from "./lighting-drafts";
import { emptyHistory } from "./draft/history";
import { noLabels } from "../model/behavior-labels";
import { mutableLighting, profileSlots, type KeyboardImage } from "../sync";

type Reports = Pick<WorkbenchState, "lightingState" | "lightingOutputMode" | "lightingExtension" | "lightingExtensionLayers" | "extensionParams">;

/** The parts of an image the lighting reports hold: the controls, the wake
 *  layers, the effect and its overlay, each read effect's parameter values.
 *  A part is absent where the keyboard has no such report. */
export function reportedParts(reports: Reports): Partial<KeyboardImage> & Pick<KeyboardImage, "wakeLayers"> {
  const parts: Partial<KeyboardImage> & Pick<KeyboardImage, "wakeLayers"> = { wakeLayers: reports.lightingOutputMode?.wake_layers ?? 0 };
  if (reports.lightingState) parts.lightingState = mutableLighting(reports.lightingState);
  if (reports.lightingExtension) parts.extension = reports.lightingExtension.state;
  if (reports.lightingExtensionLayers) parts.extensionOverlay = reports.lightingExtensionLayers.overlay ?? null;
  const params = Object.entries(reports.extensionParams);
  if (params.length > 0) parts.effectParams = Object.fromEntries(params.map(([effect, items]) => [effect, items.map((item) => item.value)]));
  return parts;
}

/** What the keyboard (or the file) holds, as the connect snapshot read it. */
export function imageOfBundle(bundle: ConnectedBundle): KeyboardImage {
  const image: KeyboardImage = {
    metadata: bundle.layerMetadata ?? [],
    layers: bundle.layers,
    encoders: bundle.layers.map(() => []),
    defaultLayer: bundle.defaultLayer,
    combos: bundle.combos,
    morse: bundle.morse,
    forks: bundle.forks,
    macroOps: bundle.macroOps,
    behaviorOptions: bundle.behaviorOptions,
    autoMouseLayers: bundle.autoMouseLayers,
    scenes: bundle.scenes,
    runtimeConditionalScenes: bundle.runtimeConditionalScenes,
    pointing: bundle.pointingConfig ? normalizePointingConfig(bundle.pointingConfig) : null,
    ...reportedParts({ ...bundle, extensionParams: {} }),
  };
  if (bundle.behavior) image.behavior = bundle.behavior;
  if (bundle.morseProfileCapacity > 0) image.morseProfiles = profileSlots(bundle.morseProfileCapacity, bundle.morseProfiles);
  if (bundle.morseHoldTriggerPositionCapacity !== null) image.holdTriggerPositions = bundle.morseHoldTriggerPositions;
  if (bundle.sceneStatus?.policy) image.layerPolicy = bundle.sceneStatus.policy;
  if (bundle.programCapacity !== null) image.program = bundle.effectProgram;
  return image;
}

export function initialWorkbenchState(bundle: ConnectedBundle): WorkbenchState {
  const applied = cellsToRecord(bundle.overlay);
  const base = imageOfBundle(bundle);
  return {
    base,
    want: base,
    basedOn: [],
    mode: "keymap",
    uiLayer: bundle.currentLayer,
    lightingState: bundle.lightingState,
    lightingOutputMode: bundle.lightingOutputMode,
    applied,
    tryOut: { ...applied },
    compiledScenes: bundle.compiledScenes,
    conditionalScenes: bundle.conditionalScenes,
    lightingControls: bundle.lightingControls,
    lightingExtension: bundle.lightingExtension,
    lightingExtensionLayers: bundle.lightingExtensionLayers,
    extensionParams: {},
    compiledScenePolicy: bundle.compiledSceneStatus?.policy ?? null,
    selection: null,
    history: emptyHistory(),
    labels: noLabels(),
    modules: [],
    keyGroups: {},
    batchMode: bundle.session.kind !== "offline", // a keyboard starts in Draft (ADR 0010)
    busy: {
      batchBusy: false,
      sendProgress: null,
      batchError: null,
      layerBusy: false,
      layerError: null,
      lightingBusy: false,
      lightingError: null,
      pointingBusy: false,
      pointingError: bundle.pointingReadError ?? null,
    },
    hoverLeds: null,
    morseProfileCapacity: bundle.morseProfileCapacity,
    morseHoldTriggerPositionCapacity: bundle.morseHoldTriggerPositionCapacity,
    autoMouseLayerCapacity: bundle.autoMouseLayerCapacity,
    device: {
      battery: bundle.battery,
      peripheralBattery: bundle.peripheralBattery,
      connection: bundle.connection,
      maintenanceMode: bundle.maintenanceMode,
      splitTransport: bundle.splitTransport,
      currentLayer: bundle.currentLayer,
      activeLayers: bundle.activeLayers,
      layerStateComplete: bundle.layerStateComplete,
      ledIndicator: bundle.ledIndicator,
      modifierState: bundle.modifierState,
      otherHalf: null,
    },
  };
}

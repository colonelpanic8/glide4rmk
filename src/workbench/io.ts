// The io facade: how the workbench reaches the keyboard. Screens call it, never
// the session. An operation, an import, Undo, Send and a single edit commit to
// what you want and go through the one write path: in Draft the commit waits for
// Send, in Live it is sent at once (ADR 0055). Paint, the rules and pointing
// being edited, and dropping or restoring the draft change what you want only
// (io-drafts). Try-out lights and device settings are never drafted (io-try-out,
// io-device, ADR 0056). Its parts are by job (io-keys, io-layers, io-lighting,
// io-settings, io-import, io-try-out, io-drafts, io-device); this file is the
// contract and puts them together.

import type { MarkedKeyGroups } from "../model/boards/marked-groups";
import type {
  BehaviorConfig,
  EncoderAction,
  KeyAction,
  LightingOverlayCell,
  LightingExtensionState,
  LightingLayerPolicy,
  LightingMutableState,
  PointingConfig,
} from "../vendor/rynk-wasm/rynk_wasm";
import type { OtherHalf, RuntimeLightingRule, RynkSession, SplitCentralLatencyPolicy } from "../session/types";
import type { SyncItem } from "../sync";
import type { BootloaderTarget } from "../model/boards";
import type { DraftGroup, KeptDraft } from "./draft/changes";
import { draftIo } from "./io-drafts";
import type {
  ConnectedBundle,
  ExtensionParamWrite,
  SlotKind,
  SlotValueOf,
  WorkbenchAction,
  WorkbenchState,
} from "../model/workbench-state";
import { bleProfilesOf, firmwareFactsOf, resolveCapabilities } from "../capabilities";
import type { SendOptions } from "./draft/send";
import type { InputOf, OperationName } from "../operations";
import { applyOperation, type Judge } from "./apply";
import { guardOf } from "./guard";
import type { LayoutImport } from "../config/transfer";
import type { LayoutNotes } from "../model/history";
import { importLayout, type LayoutImported } from "./io-import";
import { runFlow, type FlowEnvironment, type FlowRun } from "./flows";
import type { Flow } from "../operations/flows";
import { keyIo } from "./io-keys";
import { layerIo } from "./io-layers";
import { lightingIo } from "./io-lighting";
import { tryOutIo } from "./io-try-out";
import { settingsIo } from "./io-settings";
import { deviceIo, type SplitLatencyResult } from "./io-device";
import { realtimeWriter, type RealtimeWriter } from "./realtime";
import { busyOf } from "../model/busy-state";

/** How the workbench narrates a change: React's dispatch has this type, and so
 *  can anything else that keeps a workbench. */
export type WorkbenchDispatch = (action: WorkbenchAction) => void;

// guarded: Guard said no (ADR 0011). notes: what an operation says the person should look at (renamed, skipped …).
export type IoWriteResult = { ok: true; notes?: string[] } | { ok: false; message: string; guarded?: true };
/** A send's result; `waiting`, when changes still wait in the draft after it: how
 *  many, read from the state as it is then (a screen's own copy may not have caught up);
 *  `linkClosed`, when the keyboard stopped answering: the message says what is kept. */
export type SendOutcome = IoWriteResult & { waiting?: number; linkClosed?: true };
export type KeyWrite = { layer: number; row: number; col: number; action: KeyAction };

export interface WorkbenchIo {
  /** An operation (ADR 0019) on what you want: judged by Guard, one commit and
   *  one Undo step; in Draft it waits for Send, in Live it is sent at once, all or nothing. */
  apply<Name extends OperationName>(name: Name, input: InputOf<Name>): Promise<IoWriteResult>;
  /** The add-on modules the layout turns on (ADR 0028): one Undo step; the
   *  keyboard is not written, the layout file keeps them. */
  setModules(modules: readonly string[]): void;
  /** The key groups the person marks on a board the registry does not know
   *  (ADR 0057): one Undo step, kept in the layout file, never sent. */
  setKeyGroups(marks: MarkedKeyGroups): void;
  /** A layout file over what you want, committed as an operation's result is;
   *  `notes`: what the file keeps beside the keys (behavior labels, add-on modules, marked key groups). */
  importLayout(file: LayoutImport, notes?: Partial<LayoutNotes>): Promise<LayoutImported>;
  /** A Flow (ADR 0025): its script on what you want, its operations committed as one. */
  runFlow(flow: Flow, values: Readonly<Record<string, unknown>>, env: FlowEnvironment): Promise<FlowRun>;
  /** Resolves once realtime lighting has nothing waiting or being written. */
  realtimeSettled(): Promise<void>;
  setKey(layer: number, row: number, col: number, action: KeyAction): Promise<IoWriteResult>;
  /** Several keys as one change (a swap, a paste): the `set_keys` operation. */
  writeKeys(edits: readonly KeyWrite[]): Promise<IoWriteResult>;
  /** Undo or Redo: the step back or again, as an edit; in Live the keyboard follows (ADR 0018). */
  travel(direction: "undo" | "redo"): Promise<IoWriteResult>;
  /** Send the draft: only what differs from a fresh read, checked for changes made
   *  on the keyboard since (ADR 0012). What fails stays in the draft. */
  /** Ask the keyboard whether its other half shows the lights it holds, and keep
   *  the answer in `state.device.otherHalf`; a send that changed lights asks by itself. */
  checkOtherHalf(): Promise<OtherHalf | null>;
  applyBatch(options?: SendOptions): Promise<SendOutcome>;
  loadEncoder(layer: number, id: number): void;
  setEncoder(layer: number, id: number, action: EncoderAction): void;
  setDefaultLayer(layer: number): void;
  renameLayer(layer: number, name: string): Promise<IoWriteResult>;
  /** Pastes copied layers after the last one (the paste_layers operation), on a fresh read as moving a layer is. */
  pasteLayers(text: string): Promise<IoWriteResult>;
  moveLayer(layer: number, to: number): Promise<IoWriteResult>;
  deleteLayer(layer: number): Promise<IoWriteResult>;
  refreshLayerState(): void;
  refreshLighting(): void;
  setLightingState(state: LightingMutableState): void;
  setScenePolicy(policy: LightingLayerPolicy): void;
  setWakeLayers(layers: number): Promise<IoWriteResult>;
  /** Select an extension effect/palette, then write any staged parameter
   *  values for the selected effect (only when the firmware supports it). */
  setExtensionState(
    state: LightingExtensionState,
    params?: ExtensionParamWrite[],
    overlay?: number,
  ): void;
  /** Read one effect's generic parameter list. Firmware without the parameter
   *  surface records an empty list, which renders as no parameter controls. */
  loadExtensionParams(effect: number): void;
  /** Try-out lights (the overlay): never stored, outside the draft and Undo.
   *  Changes reach the keyboard after a short pause, so a Paint stroke is one write. */
  tryOut(cells: LightingOverlayCell[], erase: number[]): void;
  /** Takes every try-out light off the keyboard. */
  clearTryOut(): Promise<IoWriteResult>;
  /** Stores the try-out lights on `layer` as one change and one Undo step, then clears them. */
  keepTryOut(layer: number): Promise<IoWriteResult>;
  /** Paint and erase on a layer's lights, in what you want; refused without layer lighting. */
  paintLights(layer: number, paint: readonly LightingOverlayCell[], erase?: readonly number[]): IoWriteResult;
  /** A layer's lights made exactly `cells`, in what you want; refused without layer lighting. */
  setLayerLights(layer: number, cells: readonly LightingOverlayCell[]): IoWriteResult;
  /** The condition rules being edited, whole, in what you want; refused without a rule table. */
  setRules(cells: readonly RuntimeLightingRule[]): IoWriteResult;
  /** The condition rules back to what the keyboard holds. */
  resetRules(): void;
  /** The pointing settings being edited, in what you want; refused without pointing. */
  setPointing(config: PointingConfig): IoWriteResult;
  /** The pointing settings back to what the keyboard holds. */
  resetPointing(): void;
  /** Drops one group of Review & send (a layer change whole, with what it rewrote; ADR 0062), or all of the draft. */
  discard(group?: DraftGroup): void;
  /** Puts a draft kept from an earlier visit back over what the keyboard has now. */
  restoreDraft(kept: KeptDraft): void;
  /** Single edits: one commit each, sent at once in Live (ADR 0055); each
   *  resolves once it is in what you want, or on the keyboard. */
  setSlot<K extends SlotKind>(kind: K, index: number, value: SlotValueOf<K>): Promise<IoWriteResult>;
  setBehavior(config: BehaviorConfig): Promise<IoWriteResult>;
  reloadPointingConfig(): Promise<IoWriteResult>;
  disconnect(): void;
  /* Device settings (ADR 0056): not the layout, so at once in both modes,
   * outside the draft, Undo and Guard; refused without Bluetooth or on a file. */
  /** Makes `slot` the active Bluetooth profile and reads the connection back. */
  switchBleProfile(slot: number): Promise<IoWriteResult>;
  /** Forgets the host paired on `slot`. */
  forgetBleProfile(slot: number): Promise<IoWriteResult>;
  /** Forgets every host profile (split-half and dongle bonds stay). */
  forgetAllBleProfiles(): Promise<IoWriteResult>;
  /** Whether plugging in USB moves typing to it and unplugging hands it back to Bluetooth. */
  setFollowCable(enabled: boolean): Promise<IoWriteResult>;
  /** The split link's latency policy; answers what the keyboard now uses. */
  setSplitLatency(policy: SplitCentralLatencyPolicy): Promise<SplitLatencyResult>;
  rebootToBootloader(target?: BootloaderTarget): Promise<void>;
  resetStorage(): Promise<void>;
}

/** A dispatch for the io when the workbench's state is kept elsewhere (React's
 *  useReducer): the io reads the state right after it dispatches (a commit, then
 *  its send in Live; Undo, then its send), before that state is updated, so
 *  `current` runs the same pure reducer at once. */
export function keepingCurrent(
  current: { current: WorkbenchState },
  reduce: (state: WorkbenchState, action: WorkbenchAction) => WorkbenchState,
  dispatch: WorkbenchDispatch,
): WorkbenchDispatch {
  return (action) => {
    current.current = reduce(current.current, action);
    dispatch(action);
  };
}

/** What the connected firmware exposes, as far as the io facade needs to
 *  know: which optional surfaces exist and how much room they have. */
export interface IoFeatures {
  /** The board's id in the registry; null for a board it does not know. */
  board: string | null;
  /** How many Bluetooth profiles the keyboard has; 0 without Bluetooth. */
  bleProfiles: number;
  /** The peripheral halves beside the central one; 0 on a board that is not split. */
  splitHalves: number;
  sceneCapacity: number | null;
  sceneStyleCapacity: number | null;
  conditionalSceneCapacity: number | null;
  scenesSupported: boolean;
  conditionalScenesSupported: boolean;
  extensionSupported: boolean;
  pointingSupported: boolean;
  lightingOutputSupported: boolean;
  /** Macro slots and the bytes they share; null without macros. */
  macroSpace: { slots: number; bytes: number } | null;
  /** Hold-trigger keys the keyboard keeps for all profiles together; null when it keeps none. */
  holdTriggerCapacity: number | null;
}

export const NO_IO_FEATURES: IoFeatures = {
  board: null,
  bleProfiles: 0,
  splitHalves: 0,
  sceneCapacity: null,
  sceneStyleCapacity: null,
  conditionalSceneCapacity: null,
  scenesSupported: false,
  conditionalScenesSupported: false,
  extensionSupported: false,
  pointingSupported: false,
  lightingOutputSupported: false,
  macroSpace: null,
  holdTriggerCapacity: null,
};

/** The io facade's view of the firmware, read from the capability set so the
 *  gating lives in one place (src/capabilities). */
export function ioFeaturesFor(bundle: ConnectedBundle): IoFeatures {
  const capabilities = resolveCapabilities(firmwareFactsOf(bundle));
  return {
    board: bundle.boardProfile?.id ?? null,
    bleProfiles: bleProfilesOf(capabilities),
    splitHalves: capabilities.get("split")?.slots ?? 0,
    sceneCapacity: capabilities.get("lighting.scenes")?.slots ?? null,
    sceneStyleCapacity: capabilities.get("lighting.scenes")?.styles ?? null,
    conditionalSceneCapacity: capabilities.get("lighting.rules")?.slots ?? null,
    scenesSupported: capabilities.has("lighting.scenes"),
    conditionalScenesSupported: capabilities.has("lighting.rules"),
    extensionSupported: capabilities.has("lighting.extension"),
    pointingSupported: capabilities.has("pointing"),
    lightingOutputSupported: capabilities.has("lighting.output"),
    macroSpace: macroSpaceOf(capabilities.get("behaviors.macros")),
    holdTriggerCapacity: capabilities.get("behaviors.profiles.holdTriggers")?.slots ?? null,
  };
}

function macroSpaceOf(macros: { slots: number; bytes?: number } | undefined): IoFeatures["macroSpace"] {
  return macros ? { slots: macros.slots, bytes: macros.bytes ?? 0 } : null;
}

export interface IoOptions {
  cols: number;
  onDisconnect: () => void;
  features?: IoFeatures;
  /** Guard's say on an operation's result (ADR 0019); without one, Guard judges and
   *  refuses what it would ask about (`guardOf`). A test that wants no Guard passes `passEverything`. */
  judge?: Judge;
  /** Which half of a split board each LED is on. */
  ledNodes?: Readonly<Record<number, number>>;
  /** Whether lighting and effects reach the keyboard as they change (ADR 0019); off without one. */
  realtimeLighting?: () => boolean;
}

/** What every io part works with. */
export interface IoContext {
  session: RynkSession;
  getState: () => WorkbenchState;
  dispatch: WorkbenchDispatch;
  cols: number;
  features: IoFeatures;
  judge: Judge;
  ledNodes: Readonly<Record<number, number>>;
  /** In Draft, puts these items in what you want and answers; in Live, answers null and the caller writes. */
  draft(values: Array<{ item: SyncItem; value: unknown }>): IoWriteResult | null;
  /** Realtime lighting's writer (ADR 0019). */
  realtime: RealtimeWriter;
}

/** Build the io facade. `session` writes; `dispatch` narrates. */
export function makeIo(
  session: RynkSession,
  getState: () => WorkbenchState,
  dispatch: WorkbenchDispatch,
  { cols, onDisconnect, features = NO_IO_FEATURES, judge, ledNodes = {}, realtimeLighting = () => false }: IoOptions,
): WorkbenchIo {
  const draft: IoContext["draft"] = (values) => {
    const state = getState();
    if (!state.batchMode) return null;
    if (busyOf(state).batchBusy) return { ok: false, message: "the draft is being sent" };
    dispatch({ type: "wantSet", values });
    return { ok: true };
  };
  const realtime = realtimeWriter({ session, getState, dispatch, cols }, realtimeLighting);
  const context: IoContext = { session, getState, dispatch, cols, features, judge: judge ?? guardOf(cols), ledNodes, draft, realtime };
  return {
    apply: (name, input) => applyOperation(context, name, input),
    setModules: (modules) => dispatch({ type: "notesSet", notes: { modules } }),
    setKeyGroups: (keyGroups) => dispatch({ type: "notesSet", notes: { keyGroups } }),
    importLayout: (file, notes) => importLayout(context, file, notes),
    runFlow: (flow, values, env) => runFlow(context, flow, values, env),
    realtimeSettled: () => realtime.settled(),
    ...keyIo(context),
    ...layerIo(context),
    ...lightingIo(context),
    ...tryOutIo(context),
    ...draftIo(context),
    ...settingsIo(context),
    ...deviceIo(context),
    disconnect() {
      onDisconnect();
    },
  };
}

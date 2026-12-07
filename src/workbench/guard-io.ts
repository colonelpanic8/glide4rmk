// GLIDE4RMK Guard at the one door every key write goes through: the io (ADR
// 0011). A key, a slot and an Undo or Redo are judged as a whole before they
// are made, in Live and in Draft; Send checks the draft again, so nothing
// broken reaches the keyboard. A key the keyboard already holds is not sent at
// all (ADR 0012). Who speaks is the caller's: the screen asks in a window
// (ui/guard/guardIo.ts); any other caller (a Flow, later WebMCP) gets the
// plain voice, where a change that needs a yes is refused, as `guardOf` does.

import { judgeChange, type GuardFinding, type GuardInput } from "../domain";
import { decodeMacros, macroActions } from "../model/macros";
import { same } from "../model/deep-equal";
import type { KeyAction } from "../model/action-types";
import type { WorkbenchState } from "../model/workbench-state";
import { macroOpsOf, morseProfilesOf } from "../model/wanted";
import type { SyncItem } from "../sync";
import type { IoWriteResult, KeyWrite, WorkbenchIo } from "./io";
import { atBase, travelled } from "./draft/base";

export interface KeyWriteVoice {
  /** null when the change may go ahead, else why not. `ask`: whether a
   *  finding that needs a yes may be put to someone (Send only stops). */
  verdict(findings: GuardFinding[], after: WorkbenchState, layers: KeyAction[][], ask: boolean): Promise<string | null>;
  /** Whether Send may overwrite these items the keyboard changed since; without one it asks nobody and does not. */
  confirmOverwrite?(items: SyncItem[], state: WorkbenchState): Promise<boolean>;
}

/** No one to ask: a stop says what it broke, a change that needs a yes is refused. */
export const plainKeyWriteVoice: KeyWriteVoice = {
  async verdict(findings, _after, _layers, ask) {
    const stops = findings.filter((finding) => finding.tier === "stop");
    if (stops.length > 0) return `Nothing was changed: ${stops.length === 1 ? "a layer or slot it points at does not exist" : `${stops.length} layers and slots it points at do not exist`}`;
    const asks = findings.filter((finding) => finding.tier === "ask");
    return ask && asks.length > 0 ? "Nothing was changed: it cuts layers off, and nobody was asked" : null;
  },
};

/** What Guard compares on one side of a change: the state's tables with these keys. */
export function guardSide(state: WorkbenchState, cols: number, layers: KeyAction[][]): GuardInput {
  const macroOps = macroOpsOf(state);
  return {
    defaultLayer: state.want.defaultLayer,
    metadata: state.want.metadata,
    source: {
      layers,
      cols,
      combos: state.want.combos,
      morse: state.want.morse,
      forks: state.want.forks,
      macroCount: macroOps.length,
      macroActions: decodeMacros(macroOps).map(macroActions),
      profileSlots: morseProfilesOf(state).map((entry) => entry.index),
      profileCount: state.morseProfileCapacity,
    },
  };
}

/** `layers` with these keys written. */
export function withKeys(layers: KeyAction[][], cols: number, edits: readonly KeyWrite[]): KeyAction[][] {
  const next = layers.map((cells) => [...cells]);
  for (const { layer, row, col, action } of edits) if (next[layer]) next[layer][row * cols + col] = action;
  return next;
}

/** The io with Guard in front of every key, slot and history write. */
export function guardKeyWrites(io: WorkbenchIo, cols: number, getState: () => WorkbenchState, voice: KeyWriteVoice = plainKeyWriteVoice): WorkbenchIo {
  /** Judges the state after a change against the state now; asks or stops as the rules say. */
  const judgedState = async (afterState: WorkbenchState, after: KeyAction[][]): Promise<IoWriteResult> => {
    const state = getState();
    const findings = judgeChange(guardSide(state, cols, state.want.layers), guardSide(afterState, cols, after));
    const refused = await voice.verdict(findings, afterState, after, true);
    return refused ? { ok: false, message: refused, guarded: true } : { ok: true };
  };
  const judged = (edits: readonly KeyWrite[]) => judgedState(getState(), withKeys(getState().want.layers, cols, edits));

  return {
    ...io,
    async setKey(layer, row, col, action) {
      // RMK stores the row segment of every key it is sent, unchanged or not (ADR 0012, 0021).
      if (same(getState().want.layers[layer]?.[row * cols + col], action)) return { ok: true };
      const pass = await judged([{ layer, row, col, action }]);
      return pass.ok ? io.setKey(layer, row, col, action) : pass;
    },
    // Undo and Redo are edits like any other: what they would make is judged.
    async travel(direction) {
      const after = travelled(getState(), direction);
      if (!after) return io.travel(direction);
      const pass = await judgedState(after, after.want.layers);
      return pass.ok ? io.travel(direction) : pass;
    },
    // A morse, combo or fork slot can turn a layer on, so changing one is judged too.
    async setSlot(kind, index, value) {
      const state = getState();
      const table = [...state.want[kind]];
      table[index] = value as never;
      const pass = await judgedState({ ...state, want: { ...state.want, [kind]: table } }, state.want.layers);
      return pass.ok ? io.setSlot(kind, index, value) : pass;
    },
    // Each change in the draft was judged when it was made; Send only makes
    // sure nothing broken goes, such as a draft kept from an older session,
    // and asks before overwriting changes made on the keyboard since (ADR 0012).
    async applyBatch(options) {
      const state = getState();
      const onKeyboard = atBase(state);
      const findings = judgeChange(guardSide(onKeyboard, cols, onKeyboard.want.layers), guardSide(state, cols, state.want.layers));
      const refused = await voice.verdict(findings, state, state.want.layers, false);
      if (refused) return { ok: false, message: refused, guarded: true };
      const confirm = voice.confirmOverwrite;
      return io.applyBatch(confirm ? { confirmOverwrite: (items) => confirm(items, state), ...options } : options);
    },
  };
}

// The io's keys and encoders: one key drafted (Draft) or committed and sent at
// once through Send's path (Live), Send, Undo and Redo, encoders.

import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { sendStaged } from "./draft/send";
import { canTravel } from "./draft/selectors";
import { draftGroups, draftSize } from "./draft/changes";
import { applyOperation, commitValues } from "./apply";
import type { IoContext, IoWriteResult, WorkbenchIo } from "./io";
import { busyOf } from "../model/busy-state";

type KeyIo = Pick<WorkbenchIo, "setKey" | "writeKeys" | "travel" | "applyBatch" | "loadEncoder" | "setEncoder">;

export function keyIo(context: IoContext): KeyIo {
  const { session, getState, dispatch, cols, features } = context;
  // A send waits for an RGB Apply still being written, so the two never write the same item.
  const send = async (options?: Parameters<WorkbenchIo["applyBatch"]>[0]) => {
    await context.realtime.settled();
    return sendStaged({ session, getState, dispatch, features }, options);
  };

  const setKey = (layer: number, row: number, col: number, action: KeyAction): Promise<IoWriteResult> => {
    const staging = getState();
    if (staging.batchMode) {
      if (busyOf(staging).batchBusy) {
        return Promise.resolve({ ok: false, message: "Batch apply is in progress" });
      }
      dispatch({ type: "keyStage", layer, row, col, action });
      return Promise.resolve({ ok: true });
    }
    // Live: one commit through Send's path; Guard in front of the io judged it (todo 2).
    return commitValues(context, [{ item: { kind: "key", layer, offset: row * cols + col }, value: action }], { judged: true });
  };

  return {
    setKey,
    writeKeys(edits) {
      return applyOperation(context, "set_keys", { keys: edits });
    },
    async travel(direction) {
      const state = getState();
      if (!canTravel(state, direction)) {
        return { ok: false, message: `Nothing to ${direction} now` };
      }
      const { changes } = (direction === "undo" ? state.history.past : state.history.future).at(-1)!;
      dispatch({ type: "historyTravel", direction });
      // Live: the keyboard follows through the one write path (ADR 0018).
      if (!state.batchMode) return send({ settingNow: changes.map(({ item }) => item) });
      // Draft: RGB settings the step changed go to the keyboard at once (ADR 0019).
      if (context.realtime.enabled()) context.realtime.schedule();
      return { ok: true };
    },
    async applyBatch(options) {
      const sent = await send(options);
      const waiting = draftSize(draftGroups(getState()));
      return waiting > 0 ? { ...sent, waiting } : sent;
    },
    loadEncoder(layer, id) {
      session.keymap.getEncoder(id, layer).then(
        (action) => dispatch({ type: "encoderLoaded", layer, id, action }),
        () => {},
      );
    },
    setEncoder(layer, id, action) {
      const state = getState();
      if (state.batchMode) {
        if (!busyOf(state).batchBusy) dispatch({ type: "encoderStage", layer, id, action });
        return;
      }
      void commitValues(context, [{ item: { kind: "encoder", layer, id }, value: action }], { judged: true });
    },
  };
}

// The io's settings: combo, morse and fork slots, macros, behavior and
// pointing. (A profile's hold-trigger keys are an operation's, ADR 0020.) In Draft each changes what
// you want (ADR 0018); in Live each is one commit sent at once through Send's
// path (todo 2).

import { errorMessage } from "../session/errors";
import { commitValues } from "./apply";
import type { IoContext, WorkbenchIo } from "./io";
import { busyOf } from "../model/busy-state";

type SettingsIo = Pick<
  WorkbenchIo,
  | "setSlot"
  | "setBehavior"
  | "reloadPointingConfig"
>;

export function settingsIo(context: IoContext): SettingsIo {
  const { session, getState, dispatch, draft } = context;
  const whole = (kind: "macros" | "behavior", value: unknown) => draft([{ item: { kind }, value }]);

  return {
    setSlot(kind, index, value) {
      if (getState().batchMode) {
        dispatch({ type: "slotStage", kind, index, value });
        return Promise.resolve({ ok: true });
      }
      // Live: one commit through Send's path; Guard in front of the io judged it (todo 2).
      return commitValues(context, [{ item: { kind: "slot", table: kind, index }, value }], { judged: true });
    },
    setBehavior(config) {
      const drafted = whole("behavior", config);
      if (drafted) return Promise.resolve(drafted);
      return commitValues(context, [{ item: { kind: "behavior" }, value: config }], { judged: true });
    },
    async reloadPointingConfig() {
      if (busyOf(getState()).pointingBusy) {
        return { ok: false, message: "a pointing write is already running" };
      }
      dispatch({ type: "pointingWriteStart" });
      try {
        const config = await session.pointing.get();
        dispatch({ type: "pointingReloaded", config });
        return { ok: true };
      } catch (error) {
        const message = errorMessage(error);
        dispatch({ type: "pointingWriteErr", message });
        return { ok: false, message };
      }
    },
  };
}

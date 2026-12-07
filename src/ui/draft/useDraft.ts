// The draft, as the status chip and the review window use it. In Draft mode
// changes stay in GLIDE4RMK until Send writes them all to the keyboard in one
// go; in Live mode each change goes at once. RMK stores every write, so the
// draft is held here, not on the keyboard (docs/adr/0010-draft-and-live.md).

import { useMemo, useRef } from "react";
import { askConfirm, showToast } from "../messages/store";
import { useBusy, useWorkbench } from "../state";
import { draftGroups, draftSize, groupItems, type DraftGroup } from "../../workbench/draft/changes";
import { liveSendDue, sendWaits } from "../../workbench/draft/selectors";
import { UNATTENDED } from "../../workbench/draft/send";
import { useTerms } from "../terms";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function useDraft() {
  const { bundle, state, dispatch, io } = useWorkbench();
  const busy = useBusy();
  const latest = useRef(state);
  latest.current = state;
  const groups = useMemo(() => draftGroups(state), [state]);
  const size = draftSize(groups);
  const sending = busy.batchBusy || busy.lightingBusy;
  const term = useTerms();
  const cells = busy.sendProgress?.cells;

  return {
    /** A file has no keyboard to send to: everything is the file's. */
    offline: bundle.session.kind === "offline",
    live: !state.batchMode,
    groups,
    size,
    sending,
    /** What a send under way is doing, for its spinner: the layer lights cell by cell, then while the keyboard stores them. */
    sendingText: !cells
      ? `Sending ${plural(size, "change")}…`
      : cells.left > 0
        ? term("send.cellsLeft", cells)
        : term("send.storing", cells),

    /** Sends everything; true when the keyboard has it all. */
    async send(): Promise<boolean> {
      if (sending || size === 0) return size === 0;
      const total = size;
      const sent = await io.applyBatch();
      if (!sent.ok && sent.guarded) return false; // Guard has said why
      // What waits now, from the io: this render's state is from before the send.
      const left = sent.waiting ?? 0;
      if (sent.ok && left === 0) {
        showToast(`${plural(total, "change")} sent: the keyboard has them all`, { tone: "ok" });
        return true;
      }
      // The keyboard stopped answering: its message says what happened and what is kept.
      if (!sent.ok && sent.linkClosed) {
        showToast(sent.message, { tone: "danger" });
        return false;
      }
      const why = sent.ok ? "" : ` (${sent.message})`;
      showToast(`${plural(left, "change")} could not be sent and stay in the draft${why}: try Send again`, { tone: "danger" });
      return false;
    },

    /** Live: changes a send left behind, which wait for Review & send. */
    waiting: size > 0 && sendWaits(state),

    /** Live: what is waiting (lighting, lock and battery lights) goes through the
     *  same path as Send, when it is due and without asking anything. */
    async flush(): Promise<void> {
      if (liveSendDue(latest.current)) await io.applyBatch(UNATTENDED);
    },

    async discard() {
      const yes = await askConfirm({
        title: `Discard ${plural(size, "change")}?`,
        body: "They are not on the keyboard, and they will be gone. The keyboard keeps what it has.",
        confirmLabel: "Discard",
        danger: true,
      });
      if (yes) discardAll();
    },

    /** Drops one group of the review window. */
    discardGroup(group: DraftGroup) {
      io.discard(groupItems(latest.current, group));
    },

    async setLive(live: boolean) {
      if (!live) return dispatch({ type: "batchMode", enabled: true });
      if (size > 0) return;
      const yes = await askConfirm({
        title: "Send each change to the keyboard at once?",
        body:
          "Your keyboard keeps its layout in flash memory, which lasts for a limited number of writes.\n\n" +
          "In Live, a key change is written as you make it: once, and only what changed. Painted lights and other waiting changes are sent together after a short pause. Lights, brightness and effects wait for Apply, so dragging a slider writes nothing.\n\n" +
          "Planning many changes? Stay in Draft: Send writes them all in one go.",
        confirmLabel: "Turn on Live",
      });
      if (yes) dispatch({ type: "batchMode", enabled: false });
    },
  };

  function discardAll() {
    io.discard();
  }
}

export type Draft = ReturnType<typeof useDraft>;

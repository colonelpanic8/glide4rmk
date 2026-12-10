// Send: the draft goes to the keyboard through the one write path (ADR 0012).
// Read the keyboard fresh, check that nothing you changed was also changed on
// the keyboard since, write only what differs, read back once. What does not
// reach the keyboard stays in the draft; sending again plans what is left.

import type { WorkbenchState } from "../../model/workbench-state";
import type { RynkSession } from "../../session/types";
import {
  applyPatch,
  conflicts,
  differences,
  itemKey,
  partsOf,
  readImage,
  syncTo,
  valueAt,
  withValues,
  type ImageFeatures,
  type ReadImage,
  SyncStopped,
  type SyncItem,
  type SyncStep,
} from "../../sync";
import { errorMessage } from "../../session/errors";
import { RequestTimeout } from "../../session/link-watchdog";
import { sameValue } from "../../model/deep-equal";
import { draftOf, draftWithBasis } from "./base";
import { checkOtherHalf } from "./other-half";
import type { WorkbenchDispatch } from "../io";
import { busyOf } from "../../model/busy-state";

export interface SendOptions {
  /** Asked when items you changed were also changed on the keyboard; true sends anyway. */
  confirmOverwrite?: (items: SyncItem[]) => Promise<boolean>;
  /** Live: the items being set right now, written without asking. Any other
   *  drafted item that was also changed on the keyboard is not sent and stays
   *  in the draft, where Send asks about it. */
  settingNow?: readonly SyncItem[];
}

/** Live's own send once edits pause: nobody is there to ask, so nothing the
 *  keyboard changed is overwritten. */
export const UNATTENDED: SendOptions = { settingNow: [] };

export interface SendDeps {
  session: RynkSession;
  getState: () => WorkbenchState;
  dispatch: WorkbenchDispatch;
  features: ImageFeatures;
}

/** `unread`: the keyboard could not be read after the failure, so what reached it is not known.
 *  `linkClosed`: it stopped answering and its link was closed; the message says so and what is kept. */
export type SendResult = { ok: true } | { ok: false; message: string; guarded?: true; unread?: true; linkClosed?: true };

export async function sendStaged(deps: SendDeps, options: SendOptions = {}): Promise<SendResult> {
  const { session, getState, dispatch, features } = deps;
  const start = getState();
  if (busyOf(start).batchBusy) return { ok: false, message: "the draft is already being sent" };
  const patch = draftWithBasis(start);
  if (patch.length === 0) return { ok: true };
  dispatch({ type: "batchApplyStart" });
  // Read what the base holds, so the read-back can take its place.
  const reading = { ...features, ...partsOf(start.base) };
  let sent: SyncItem[] = [];
  try {
    // The draft on top of what the keyboard holds now; what you started from is
    // the same with each drafted item as it was based on (an item never read,
    // such as an encoder, was based on nothing and cannot clash).
    const now = await readImage(session, reading);
    const want = applyPatch(now, patch, "after");
    const startedFrom = applyPatch(now, patch.filter(({ before }) => before !== undefined), "before");
    const clashes = conflicts(startedFrom, now, want);
    let sending = want;
    if (options.settingNow) {
      const mine = new Set(options.settingNow.map(itemKey));
      const others = clashes.filter((item) => !mine.has(itemKey(item)));
      sending = withValues(want, others.map((item) => ({ item, value: valueAt(now, item) })));
    } else if (clashes.length > 0 && options.confirmOverwrite && !(await options.confirmOverwrite(clashes))) {
      // The read stays: Discard lands on what the keyboard holds.
      stored(now);
      const message = "Not sent: the keyboard keeps its own changes";
      dispatch({ type: "batchApplyDone", error: message });
      return { ok: false, message, guarded: true };
    }
    sent = differences(now, sending).map(({ item }) => item);
    const { readback } = await syncTo(session, now, sending, reading, (progress) => dispatch({ type: "sendProgress", progress }));
    stored(readback, sent);
    const lit = patch.some(({ item }) => item.kind === "lighting" || item.kind === "rules");
    if (lit) dispatch({ type: "lightingStateSet", state: await session.lighting.state() });
    dispatch({ type: "batchApplyDone", error: leftBehind() });
    // The send is done; whether the other half took the lights is known a moment later.
    if (lit) void checkOtherHalf(session, dispatch);
    return { ok: true };
  } catch (error) {
    const message = error instanceof SyncStopped ? stoppedMessage(error) : errorMessage(error);
    // Whatever reached the keyboard leaves the draft; the rest is sent next time.
    let unread = false;
    try {
      stored(await readImage(session, reading), sent);
    } catch {
      // The keyboard cannot be read now: everything stays in the draft.
      unread = true;
    }
    dispatch({ type: "batchApplyDone", error: message });
    const closed = error instanceof SyncStopped && error.cause instanceof RequestTimeout ? { linkClosed: true as const } : {};
    return unread ? { ok: false, message, unread, ...closed } : { ok: false, message, ...closed };
  }

  /** Why changes this send held are still in the draft as they were; null when none are. */
  function leftBehind(): string | null {
    const drafted = new Map(draftOf(getState()).changes.map(({ item, after }) => [itemKey(item), after]));
    const left = patch.filter(({ item, after }) => drafted.has(itemKey(item)) && sameValue(drafted.get(itemKey(item)), after)).length;
    return left === 0 ? null : `${left} ${left === 1 ? "change waits" : "changes wait"} for Send: the keyboard holds something else there`;
  }

  /** The keyboard now holds what was read: what reached it is no longer in the
   *  draft, and what this send wrote (`wrote`) is based on it. */
  function stored({ activeLayers: _layers, layerStateComplete: _complete, ...image }: ReadImage, wrote: SyncItem[] = []) {
    dispatch({ type: "draftStored", image, wrote });
  }
}

/** Why a write stopped, leading with what it means. A keyboard that does not
 *  answer has had its link closed (`link-watchdog.ts`): nothing after the
 *  part it was storing was written, and the draft keeps all that is not
 *  read back from the keyboard once it is connected again. */
export function stoppedMessage(error: SyncStopped): string {
  const part = failedPart(error.step);
  if (!(error.cause instanceof RequestTimeout)) return `${part} did not reach the keyboard: ${errorMessage(error.cause ?? error)}`;
  const seconds = Math.round(error.cause.timeoutMs / 1000);
  const lead = error.done === 0 ? "Nothing was saved" : "Only part of the draft was saved";
  return (
    `${lead}: the keyboard did not answer in ${seconds} s while storing ${lowerFirst(part)}, so the link was closed. ` +
    "Your changes stay in the draft: connect again and Send, which sends only what the keyboard does not have."
  );
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** The part of the draft a failed write was carrying, so the message says where to look. */
function failedPart(step: SyncStep): string {
  switch (step.kind) {
    case "rules":
      return `The lighting rules (${step.value.length})`;
    case "scenes":
      return `The layer lights (${step.value.length} cells)`;
    case "keys":
      return `Layer ${step.layer + 1}'s row ${step.row + 1}`;
    case "layerMetadata":
      return `Layer ${step.layer + 1}'s name`;
    case "wakeLayers":
      return "The layers that wake the lights";
    case "program":
      return `The effect program (${step.value.length} bytes)`;
    default:
      return `A change (${step.kind})`;
  }
}

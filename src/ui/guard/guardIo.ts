// GLIDE4RMK Guard's voice on the screen (ADR 0011): the io's key-write guard
// (`guardKeyWrites`, workbench/guard-io.ts) and its judge (`guardOf`,
// workbench/guard.ts) speak here with this board's names, a toast when they
// stop a change and a question in a window when it needs a yes.

import type { GuardFinding } from "../../domain";
import { keyActionIsBound } from "../../domain";
import type { KeyAction } from "../../model/action-types";
import type { ConnectedBundle } from "../../workbench";
import { guardKeyWrites, guardOf, type Judge, type KeyWriteVoice, type WorkbenchIo, type WorkbenchState } from "../../workbench";
import { keyAtPosition, keyPlaceName } from "../../model/key-address";
import { layerName } from "../layer-names";
import { askConfirm, showToast } from "../messages/store";
import { layerMetadataOf } from "../../model/wanted";
import { askRequest, overwriteRequest, stopText, type GuardNames } from "./words";

/** How Guard names layers and keys on this board. */
function namesFor(bundle: ConnectedBundle) {
  const cols = bundle.caps.num_cols;
  return (metadata: ReturnType<typeof layerMetadataOf>, layers: KeyAction[][]): GuardNames => ({
    cols,
    layerName: (layer) => layerName(metadata, layer),
    keyName: (row, col) => keyPlaceName(keyAtPosition(bundle.model.keys, { row, col })),
    keysOn: (layer) => layers[layer]?.filter(keyActionIsBound).length ?? 0,
  });
}

/** null when the change may go ahead; else why it does not. */
async function verdict(findings: GuardFinding[], named: GuardNames, ask: boolean): Promise<string | null> {
  const stops = findings.filter((finding) => finding.tier === "stop");
  if (stops.length > 0) {
    const text = stopText(stops, named);
    showToast(text, { tone: "danger", guard: true });
    return text;
  }
  const asks = findings.filter((finding) => finding.tier === "ask");
  if (!ask || asks.length === 0) return null;
  return (await askConfirm(askRequest(asks, named))) ? null : "Rejected, so nothing was changed";
}

/** Guard's say on an operation's result: the io's judge (`guardOf`), speaking
 *  with this board's names and asking the person (ADR 0011, 0019). */
export function guardJudge(bundle: ConnectedBundle): Judge {
  const names = namesFor(bundle);
  const named = (after: { metadata: WorkbenchState["want"]["metadata"]; layers: KeyAction[][] }) =>
    names(after.metadata.length > 0 ? after.metadata : null, after.layers);
  return guardOf(bundle.caps.num_cols, {
    stopped(stops, after) {
      const text = stopText(stops, named(after));
      showToast(text, { tone: "danger", guard: true });
      return text;
    },
    ask: (asks, after) => askConfirm(askRequest(asks, named(after))),
  });
}

/** The screen's voice for the key-write guard: toasts, questions and this board's names. */
export function screenVoice(bundle: ConnectedBundle): KeyWriteVoice {
  const named = namesFor(bundle);
  const names = (state: WorkbenchState, layers: KeyAction[][]) => named(layerMetadataOf(state), layers);
  return {
    verdict: (findings, after, layers, ask) => verdict(findings, names(after, layers), ask),
    confirmOverwrite: (items, state) => askConfirm(overwriteRequest(items, names(state, state.want.layers))),
  };
}

/** The io with Guard in front of every key write, speaking on the screen. */
export function guardIo(io: WorkbenchIo, bundle: ConnectedBundle, getState: () => WorkbenchState): WorkbenchIo {
  return guardKeyWrites(io, bundle.caps.num_cols, getState, screenVoice(bundle));
}

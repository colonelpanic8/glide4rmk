// A behavior kind's section in the Behaviors area (ADR 0020): its rows, and
// Create, which opens the editor on a new one. The profiles' list starts with
// the board default, whose keys that make a hold open in the editor shell too
// (ADR 0051), when the keyboard keeps such keys.

import { termFor, useTerms, useWording } from "../terms";
import { Button } from "../kit";
import { PlusIcon } from "../icons";
import { CenterScroll } from "../advanced/bits";
import { DEFAULT_TAP_HOLD_PROFILE } from "../../model/morse";
import { holdTriggersOf } from "../../model/hold-triggers";
import { useWorkbench } from "../state";
import { useCapability } from "../use-capabilities";
import { useHoldKeysSummary } from "./editor/holdKeysSummary";
import { useLibraryInput } from "./useLibrary";
import { useBehaviorKinds } from "./useBehaviorKinds";
import { useBehaviorActions } from "./useBehaviorActions";
import { BehaviorRows } from "./BehaviorRows";
import { LIBRARY_KINDS, libraryRows, type LibraryKind } from "./library";
import { holdTriggerPositionsOf } from "../../model/wanted";

/** The board default's row: what its keys that make a hold are, opening its editor. */
function BoardDefaultRow({ onOpen }: { onOpen: () => void }) {
  const { state } = useWorkbench();
  const term = useTerms();
  const summary = useHoldKeysSummary();
  const keys = holdTriggersOf(holdTriggerPositionsOf(state), DEFAULT_TAP_HOLD_PROFILE);
  return (
    <button
      type="button"
      data-testid="profile-default"
      onClick={onOpen}
      className="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-lg border border-line bg-raised px-3 py-2 text-left hover:border-warn/40"
    >
      <span className="text-body font-semibold text-ink">{term("profile.default")}</span>
      <span className="text-small text-mute">{term("profile.defaultSub")}</span>
      <span className="text-small text-faint">
        {term("holdKeys.title")}: {summary(keys, 0)}
      </span>
    </button>
  );
}

export function KindList({ kind }: { kind: LibraryKind }) {
  const input = useLibraryInput();
  const wording = useWording();
  const { writable } = useBehaviorKinds();
  const actions = useBehaviorActions();
  const keysTable = useCapability("behaviors.profiles.holdTriggers");
  const rows = libraryRows(kind, input);
  return (
    <CenterScroll>
      {writable(kind) && (
        <Button onClick={() => actions.open(kind, "new")} className="w-full border-dashed border-line-strong py-2.5 font-semibold text-mute hover:text-ink">
          <PlusIcon size={12} /> Create {termFor(LIBRARY_KINDS[kind].one, wording).toLowerCase()}
        </Button>
      )}
      {kind === "profiles" && keysTable && <BoardDefaultRow onOpen={() => actions.open("profiles", DEFAULT_TAP_HOLD_PROFILE)} />}
      {rows.length === 0 && <p className="rounded-xl border border-line-soft bg-panel px-4 py-8 text-center text-body text-faint">None created yet.</p>}
      <BehaviorRows rows={rows} />
    </CenterScroll>
  );
}

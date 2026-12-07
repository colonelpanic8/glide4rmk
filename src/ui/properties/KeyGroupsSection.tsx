// Layout properties → Details → Key groups (ADR 0057): on a board the registry
// does not know, the person marks which keys are the letters, the home row,
// the thumbs and the other rows, so Flows that need them run there too. Keys
// are chosen on the keymap first; the layout file keeps the marks, one Undo
// step each. A board whose profile has its groups shows nothing here.

import { selectedKeys } from "../../model/key-selection";
import { KEY_GROUP_NAMES, type KeyGroupName } from "../../model/boards/key-groups";
import { withGroupMarked } from "../../model/boards/marked-groups";
import { Button } from "../kit";
import { useWorkbench } from "../state";

const NAMES: Readonly<Record<KeyGroupName, string>> = {
  letters: "Letters",
  home_row: "Home row",
  thumbs: "Thumbs",
  numbers: "Number row",
  function: "Function row",
  bottom: "Bottom row",
};

const keys = (count: number) => `${count} key${count === 1 ? "" : "s"}`;

export function KeyGroupsSection({ label }: { label: string }) {
  const { bundle, state, io } = useWorkbench();
  if (bundle.boardProfile?.keyGroups) return null;
  const chosen = selectedKeys(state.selection);

  return (
    <>
      <span className={label}>Key groups</span>
      <p className="mb-2 text-small text-faint">
        Flows that work on the letters, the home row or the thumbs need to know where they are on this keyboard. Select the keys on the keymap,
        then mark them here; the layout file keeps it.
      </p>
      <div className="flex flex-col gap-1.5">
        {KEY_GROUP_NAMES.map((name) => {
          const marked = state.keyGroups[name]?.length ?? 0;
          return (
            <div key={name} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-raised px-4 py-2">
              <span className="min-w-0">
                <span className="block text-ui font-semibold text-ink">{NAMES[name]}</span>
                <span className="block text-small text-mute">{marked ? keys(marked) : "Not marked"}</span>
              </span>
              <span className="flex shrink-0 gap-1.5">
                <Button
                  variant="outline"
                  disabled={chosen.length === 0}
                  reason={chosen.length === 0 ? "Select the keys on the keymap first" : undefined}
                  onClick={() => io.setKeyGroups(withGroupMarked(state.keyGroups, name, chosen))}
                >
                  {chosen.length ? `Mark ${keys(chosen.length)}` : "Mark"}
                </Button>
                {marked > 0 && (
                  <Button variant="ghost" onClick={() => io.setKeyGroups(withGroupMarked(state.keyGroups, name, []))}>
                    Clear
                  </Button>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

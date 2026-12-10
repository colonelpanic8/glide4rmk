// A list of behavior rows with their menu (ADR 0020): open, rename in the row,
// copy, paste and delete (a copy of a behavior is Copy, then Paste). Ctrl/⌘-
// click picks several to copy; Ctrl/⌘ C and V in the list copy and paste. The
// library's lists and a kind's section both draw their rows with it.

import { useState } from "react";
import { RowMenu, useRowMenu, type MenuEntry } from "../RowMenu";
import { useTerms } from "../terms";
import { copyLabel, listPasteLabel, pasteBlocked } from "../clipboard/clipBar";
import { ListPaste, PickBar } from "../clipboard/ListClipboard";
import { onClipKeys } from "../clipboard/listKeys";
import { usePick } from "../clipboard/usePick";
import { BehaviorRow } from "./BehaviorRow";
import { useBehaviorActions } from "./useBehaviorActions";
import { rowKey } from "./all-behaviors";
import type { LibraryKind, LibraryRow } from "./library";
import { BehaviorDetails } from "../details/RowDetails";

/** `withPaste`: the list's own Paste above the rows, while the clipboard holds behaviors (the Behavior Library). */
export function BehaviorRows({ rows, withPaste = false }: { rows: readonly LibraryRow[]; withPaste?: boolean }) {
  const term = useTerms();
  const actions = useBehaviorActions();
  const menu = useRowMenu<string>();
  const pick = usePick<string>();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [details, setDetails] = useState<{ kind: LibraryKind; index: number } | null>(null);
  const atRow = menu.at ? rows.find((row) => rowKey(row) === menu.at?.id) : undefined;
  const pasteBlock = pasteBlocked(actions.held, "behaviors", term);
  const rowActions = (row: LibraryRow): MenuEntry[] => [
    { id: "open", label: "Open in editor" },
    { id: "rename", label: term("menu.rename") },
    "-",
    { id: "copy", label: copyLabel("behaviors", pick.rowsFor(rowKey(row)).length, term) },
    { id: "paste", label: listPasteLabel(actions.held, "behaviors", term), disabled: pasteBlock !== null, reason: pasteBlock ?? undefined },
    { id: "details", label: term("details.show") },
    "-",
    { id: "delete", label: "Delete", danger: true },
  ];
  const copy = (keys: readonly string[]) => {
    actions.copy(rows.filter((row) => keys.includes(rowKey(row))));
    if (pick.picked.size > 0) pick.markCopied();
  };
  const paste = () => {
    pick.clear();
    return actions.paste();
  };
  const run = async (id: string, row: LibraryRow) => {
    if (id === "open") actions.open(row.kind, row.index);
    else if (id === "rename") setRenaming(rowKey(row));
    else if (id === "copy") copy(pick.rowsFor(rowKey(row)));
    else if (id === "paste") await paste();
    else if (id === "details") setDetails({ kind: row.kind, index: row.index });
    else if (id === "delete") await actions.remove(row);
  };
  return (
    <div data-clip-list className="flex flex-col gap-2" onKeyDown={onClipKeys(() => copy([...pick.picked]), () => void paste())}>
      {withPaste && <ListPaste kind="behaviors" onPaste={() => void paste()} />}
      <PickBar kind="behaviors" count={pick.picked.size} copied={pick.copied} onCopy={() => copy([...pick.picked])} onClear={pick.clear} />
      {rows.map((row) => (
        <div key={rowKey(row)} {...menu.rowProps(rowKey(row))}>
          <BehaviorRow
            row={row}
            renaming={renaming === rowKey(row)}
            picked={pick.isPicked(rowKey(row))}
            menuOpen={menu.openFor === rowKey(row)}
            onOpen={(event) => pick.click(event, rowKey(row), () => actions.open(row.kind, row.index))}
            onMenu={(event) => menu.openFrom(event, rowKey(row))}
            onRename={(name) => actions.rename(row, name)}
            onRenameDone={() => setRenaming(null)}
          />
        </div>
      ))}
      {menu.at && atRow && <RowMenu x={menu.at.x} y={menu.at.y} label={atRow.name} items={rowActions(atRow)} onAction={(id) => void run(id, atRow)} onClose={menu.close} />}
      {details && <BehaviorDetails kind={details.kind} index={details.index} onClose={() => setDetails(null)} />}
    </div>
  );
}

// The side panel's combo list, as in GLIDE: Create Combo, a search and a
// layer filter, then the combos as cards (a small keyboard with their keys)
// or as a list. A combo stored once per layer shows once, with its layers. Clicking one (or Create) opens it in Focus Mode; its ⋮ menu
// edits, renames (in the card, ADR 0048), copies, pastes or deletes it. Ctrl/⌘-click picks several to copy; Ctrl/⌘ C and V in the list copy and paste.

import { useState, useSyncExternalStore } from "react";
import { comboGroups, comboIsEmpty, comboOutput, comboTriggerCount, comboTwins, groupLayers } from "../../model/combos";
import { emptyCombo } from "../../model/slots";
import { comboTitle, labelAt } from "../../model/behavior-labels";

import { layerName } from "../layer-names";
import { showToast } from "../messages/store";
import { createSetting, SETTING_KEYS } from "../settings";
import { useWorkbench } from "../state";
import { useCapability } from "../use-capabilities";
import { useTerms } from "../terms";
import { Button, cx, TextInput } from "../kit";
import { PlusIcon } from "../icons";
import { RowMenu, useRowMenu } from "../RowMenu";
import { ComboCard } from "./ComboCard";
import { useKeyText } from "../useKeyText";
import { useMagicClipboard } from "../clipboard/useMagicClipboard";
import { usePick } from "../clipboard/usePick";
import { ListPaste, PickBar } from "../clipboard/ListClipboard";
import { onClipKeys } from "../clipboard/listKeys";
import { copyLabel, listPasteLabel, pasteBlocked } from "../clipboard/clipBar";
import { layerMetadataOf } from "../../model/wanted";
import { ComboDetails } from "../details/RowDetails";

type View = "cards" | "list";
const comboView = createSetting<View>(SETTING_KEYS.comboView, (raw) => (raw === "list" ? "list" : "cards"));

function ViewSwitch({ value }: { value: View }) {
  return (
    <div className="flex shrink-0 rounded-lg border border-line p-0.5">
      {(["cards", "list"] as const).map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={value === view}
          onClick={() => comboView.set(view)}
          className={cx(
            "cursor-pointer rounded-md px-2.5 py-1 text-small font-semibold capitalize transition-colors",
            value === view ? "bg-raised text-accent" : "text-mute hover:text-ink",
          )}
        >
          {view}
        </button>
      ))}
    </div>
  );
}

export function ComboList() {
  const keyText = useKeyText();
  const { bundle, state, dispatch, io } = useWorkbench();
  const term = useTerms();
  const menu = useRowMenu<number>();
  const magic = useMagicClipboard();
  const pick = usePick<number>();
  const view = useSyncExternalStore(comboView.subscribe, comboView.get, comboView.get);
  const [query, setQuery] = useState("");
  const [layerFilter, setLayerFilter] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [details, setDetails] = useState<number | null>(null);
  const title = (index: number) => comboTitle(state.labels, index);
  const capacity = useCapability("combos")?.slots ?? 0;
  const editing = state.selection?.type === "combo" ? state.selection.index : null;
  const used = state.want.combos.filter((combo) => !comboIsEmpty(combo)).length;
  const free = state.want.combos.findIndex(comboIsEmpty);
  const needle = query.trim().toLowerCase();
  const groups = comboGroups(state.want.combos);
  if (editing !== null && !groups.some((group) => group.includes(editing))) groups.push([editing]);
  const rows = groups
    .map((slots) => ({ slots, index: slots[0], combo: state.want.combos[slots[0]] }))
    .filter(({ combo, slots }) => comboTriggerCount(combo) > 0 || (editing !== null && slots.includes(editing)))
    .filter(({ slots }) => {
      const layers = groupLayers(state.want.combos, slots);
      return layerFilter === null || layers === undefined || layers.includes(layerFilter);
    })
    .filter(
      ({ combo, slots }) =>
        !needle ||
        `${slots.map((slot) => `c${slot}`).join(" ")} ${labelAt(state.labels, "combos", slots[0])?.name ?? ""} ${keyText.describe(comboOutput(combo))}`
          .toLowerCase()
          .includes(needle),
    );
  const focus = (index: number) => dispatch({ type: "select", selection: { type: "combo", index } });

  /** Copies these combos with every slot each is stored in (one per layer). */
  const copy = (leaders: readonly number[]) => {
    if (leaders.length === 0) return;
    magic.copyCombos(leaders.map((index) => groups.find((group) => group.includes(index)) ?? [index]));
    if (pick.picked.size > 0) pick.markCopied();
  };
  const pasteBlock = pasteBlocked(magic.held, "combos", term);
  const paste = () => {
    pick.clear();
    if (pasteBlock === null) void magic.paste("combos");
    else showToast(pasteBlock, { tone: "danger" });
  };

  const rename = async (index: number, name: string) => {
    const result = await io.apply("rename_combo", { slot: index, name });
    if (result.ok) setRenaming(null);
  };

  /** Deletes the combo on every layer it is on, as one change. */
  const remove = (index: number) => {
    const slots = groups.find((group) => group.includes(index)) ?? [index];
    const before = slots.map((slot) => ({ slot, combo: state.want.combos[slot], name: labelAt(state.labels, "combos", slot)?.name ?? "" }));
    if (editing !== null && slots.includes(editing)) dispatch({ type: "select", selection: null });
    void io.apply("set_combos", { combos: slots.map((slot) => ({ slot, combo: emptyCombo() })) });
    showToast(term("combo.deleted", { name: title(index) }), { action: { label: "Undo", run: () => void io.apply("set_combos", { combos: before }) } });
  };

  if (capacity === 0) {
    return <p className="px-1 text-small leading-relaxed text-faint">This keyboard has no combos.</p>;
  }
  return (
    <div data-clip-list className="flex flex-col gap-2" onKeyDown={onClipKeys(() => copy(pick.picked.size > 0 ? [...pick.picked] : editing !== null ? [editing] : []), paste)}>
      <Button
        onClick={() => focus(free)}
        disabled={free === -1}
        reason={`All ${capacity} combos are in use: delete one first`}
        className="w-full border-dashed border-line-strong py-2.5 font-semibold text-mute hover:text-ink"
      >
        <PlusIcon size={12} /> Create {term("section.combos").toLowerCase().replace(/s$/, "")}
      </Button>
      {used > 0 && (
        <>
          <TextInput
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, action or number (C3)"
            aria-label="Search combos"
          />
          <div className="flex gap-2">
            <select
              value={layerFilter ?? ""}
              onChange={(event) => setLayerFilter(event.target.value === "" ? null : Number(event.target.value))}
              aria-label="Show combos on"
              className="min-w-0 flex-1 rounded-lg border border-line bg-well px-2 py-1.5 text-body text-ink"
            >
              <option value="">All Layers</option>
              {Array.from({ length: bundle.caps.num_layers }, (_, layer) => (
                <option key={layer} value={layer}>
                  {layerName(layerMetadataOf(state), layer)}
                </option>
              ))}
            </select>
            <ViewSwitch value={view} />
          </div>
        </>
      )}
      <ListPaste kind="combos" onPaste={paste} />
      <PickBar kind="combos" count={pick.picked.size} copied={pick.copied} onCopy={() => copy([...pick.picked])} onClear={pick.clear} />
      {used === 0 && editing === null && (
        <p className="px-1 pt-2 text-small leading-relaxed text-faint">
          No combos yet. A combo does something when several keys are pressed together.
        </p>
      )}
      {used > 0 && rows.length === 0 && <p className="px-1 pt-2 text-small text-faint">No combos match.</p>}
      {rows.map(({ combo, index, slots }) => (
        <ComboCard
          key={index}
          index={index}
          name={labelAt(state.labels, "combos", index)?.name ?? ""}
          renaming={renaming === index}
          onRename={(name) => void rename(index, name)}
          onRenameEnd={() => setRenaming(null)}
          combo={combo}
          layers={groupLayers(state.want.combos, slots) ?? [undefined]}
          twins={comboTwins(state.want.combos, index).length}
          view={view}
          open={editing !== null && slots.includes(editing) && pick.picked.size === 0}
          picked={pick.isPicked(index)}
          menuOpen={menu.openFor === index}
          onOpen={(event) => pick.click(event, index, () => focus(index))}
          onMenu={(event) => menu.openFrom(event, index)}
          rowProps={menu.rowProps(index)}
        />
      ))}
      {menu.at && (
        <RowMenu
          x={menu.at.x}
          y={menu.at.y}
          label={`Combo ${title(menu.at.id)}`}
          items={[
            { id: "edit", label: term("combo.edit") },
            { id: "rename", label: term("menu.rename") },
            "-",
            { id: "copy", label: copyLabel("combos", pick.rowsFor(menu.at.id).length, term) },
            { id: "paste", label: listPasteLabel(magic.held, "combos", term), disabled: pasteBlock !== null, reason: pasteBlock ?? undefined },
            { id: "details", label: term("details.show") },
            "-",
            { id: "delete", label: "Delete", danger: true },
          ]}
          onAction={(id) => {
            if (!menu.at) return;
            if (id === "edit") focus(menu.at.id);
            else if (id === "rename") setRenaming(menu.at.id);
            else if (id === "copy") copy(pick.rowsFor(menu.at.id));
            else if (id === "paste") paste();
            else if (id === "details") setDetails(menu.at.id);
            else if (id === "delete") remove(menu.at.id);
          }}
          onClose={menu.close}
        />
      )}
      {details !== null && <ComboDetails slot={details} onClose={() => setDetails(null)} />}
      <p className="px-1 pt-1 text-caption text-faint">
        {used} of {capacity} used
      </p>
    </div>
  );
}

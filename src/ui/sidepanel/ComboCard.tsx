// One combo in the side panel, as in GLIDE: its number, name and action, then (as a
// card) a small keyboard with its keys marked and the layers it works on, or
// (as a list row) how many keys it has. A warning says what it lacks. A combo
// stored once per layer is one card with a chip per layer. Renamed in the card.

import { useState, type MouseEvent, type ReactNode } from "react";
import type { ComboDefinition, KeyAction } from "../../model/action-types";
import { actionThrough, comboHasKey, comboLayer, comboNeeds, comboOutput, comboTriggerCount } from "../../model/combos";
import { MiniBoard } from "../canvas/MiniBoard";

import { layerName } from "../layer-names";
import { useWorkbench } from "../state";
import { cx } from "../kit";
import { MoreIcon, WarningIcon } from "../icons";
import { PICKED } from "../clipboard/listKeys";
import { useKeyText } from "../useKeyText";
import { useTerms, type TermLookup } from "../terms";
import { layerMetadataOf } from "../../model/wanted";

function warningOf(combo: ComboDefinition, twins: number, term: TermLookup): string | null {
  const needs = comboNeeds(combo);
  if (needs === "action") return term("combo.noOutput");
  if (needs === "keys") return term("combo.needsKey");
  return twins > 0 ? term("combo.duplicateKeys") : null;
}

function LayerChip({ children }: { children: ReactNode }) {
  return <span className="rounded border border-line-strong px-1.5 py-px text-caption font-semibold text-mute">{children}</span>;
}

/** The combo's name, edited in its card: Enter keeps it, Escape or leaving puts it back. */
function RenameField({ name, index, onRename, onEnd }: { name: string; index: number; onRename: (name: string) => void; onEnd: () => void }) {
  const term = useTerms();
  const [value, setValue] = useState(name);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onRename(value);
      }}
    >
      <input
        autoFocus
        value={value}
        maxLength={40}
        placeholder={`C${index}`}
        aria-label={term("combo.name")}
        onChange={(event) => setValue(event.target.value)}
        onBlur={onEnd}
        onKeyDown={(event) => {
          if (event.key === "Escape") onEnd();
        }}
        className="w-full rounded-lg border border-accent bg-panel px-3 py-1.5 text-body font-semibold text-ink outline-none"
      />
    </form>
  );
}

export function ComboCard({
  index,
  name,
  renaming,
  onRename,
  onRenameEnd,
  combo,
  layers,
  twins,
  view,
  open,
  picked = false,
  menuOpen,
  onOpen,
  onMenu,
  rowProps,
}: {
  index: number;
  /** Its name (ADR 0048); empty shows only C and its slot. */
  name: string;
  renaming: boolean;
  onRename: (name: string) => void;
  onRenameEnd: () => void;
  combo: ComboDefinition;
  /** The layers it works on; undefined is every layer. */
  layers: readonly (number | undefined)[];
  twins: number;
  view: "cards" | "list";
  open: boolean;
  /** Picked for Copy (Ctrl/⌘-click): tinted as every list tints it. */
  picked?: boolean;
  menuOpen: boolean;
  onOpen: (event: MouseEvent) => void;
  onMenu: (event: React.MouseEvent<HTMLElement>) => void;
  rowProps: object;
}) {
  const keyText = useKeyText();
  const term = useTerms();
  const { bundle, state } = useWorkbench();
  const layer = comboLayer(combo);
  const sorted = [...layers].sort((a, b) => (a ?? -1) - (b ?? -1));
  const warning = warningOf(combo, twins, term);
  const action = keyText.glyph(comboOutput(combo)).text || term("combo.noOutput");
  // A combo of actions is matched on its own layer, else the default one.
  const actionAt = (row: number, col: number): KeyAction =>
    actionThrough(state.want.layers, layer ?? state.want.defaultLayer, row * bundle.caps.num_cols + col);

  return (
    <div
      {...rowProps}
      data-testid="combo-row"
      className={cx(
        "group relative flex flex-col gap-2 rounded-xl border p-2 transition-all duration-200",
        picked
          ? PICKED
          : open
          ? "border-accent bg-raised shadow-sm"
          : menuOpen
            ? "border-line-strong bg-panel"
            : "border-transparent hover:border-line-strong hover:bg-panel",
      )}
    >
      {renaming ? (
        <RenameField name={name} index={index} onRename={onRename} onEnd={onRenameEnd} />
      ) : (
      <div className="flex items-center">
        <button
          type="button"
          aria-current={open ? "true" : undefined}
          aria-pressed={picked || undefined}
          onClick={onOpen}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 pl-1 text-left"
        >
          <span
            className={cx(
              "flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-caption",
              open ? "border-accent bg-accent-fill text-on-accent" : "border-line-strong text-mute",
            )}
          >
            C{index}
          </span>
          {name && <span className={cx("min-w-0 truncate text-body font-semibold", open ? "text-accent" : "text-ink")}>{name}</span>}
          <span
            className={cx(
              "min-w-0 flex-1 truncate text-body",
              name ? "text-mute" : cx("font-semibold", open ? "text-accent" : "text-ink"),
            )}
          >
            {action}
          </span>
          {view === "list" && <span className="shrink-0 text-small text-faint">{term("combo.keyCount", { count: comboTriggerCount(combo) })}</span>}
        </button>
        <button
          type="button"
          aria-label={`Actions for combo ${name || `C${index}`}`}
          title="Combo actions (or right-click the combo)"
          onClick={onMenu}
          className={cx(
            "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-mute transition-[opacity,visibility] hover:bg-hover hover:text-ink",
            open || menuOpen ? "opacity-100" : "sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
          )}
        >
          <MoreIcon size={15} />
        </button>
      </div>
      )}
      {view === "cards" && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={onOpen}
          className="h-16 cursor-pointer rounded-lg border border-line bg-well px-3 py-2"
        >
          <MiniBoard model={bundle.model} marked={(key) => comboHasKey(combo, key, actionAt(key.row, key.col))} />
        </button>
      )}
      {(view === "cards" || warning) && (
        <div className="flex flex-wrap items-center gap-1.5 pl-1">
          {view === "cards" &&
            sorted.map((one) => <LayerChip key={one ?? "all"}>{one === undefined ? term("combo.allLayers") : layerName(layerMetadataOf(state), one)}</LayerChip>)}
          {warning && (
            <span className="flex items-center gap-1 text-small font-semibold text-warn">
              <WarningIcon size={11} /> {warning}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

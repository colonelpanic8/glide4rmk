// Combos: trigger keys are captured by clicking keys on the board canvas;
// the output is picked with the standard action editor.

import { useState } from "react";
import type { ReactNode } from "react";
import type { KeyAction, MatrixPosition } from "../../model/action-types";
import type { KeyView } from "../../model/keyboard";
import { BoardWell, KeyboardCanvas } from "../KeyboardCanvas";
import type { KeyDecor } from "../KeyboardCanvas";

import {
  keyAddressLabel,
  keyAtPosition,
  keyHoverTitle,
} from "../key-address";
import { ActionEditor } from "../keymap/ActionEditor";
import { SlotPicker } from "../keymap/SlotPicker";
import { useWorkbench } from "../state";
import { useCapability } from "../use-capabilities";
import { same } from "../../model/deep-equal";
import { emptyCombo } from "../../model/slots";
import { Button, Chip, InspectorShell, SectionLabel, cx } from "../kit";
import { CloseIcon, PlusIcon, TrashIcon } from "../icons";
import { comboIsEmpty } from "./bits";
import { useSlotEditor } from "./use-slot-editor";
import {
  comboIsActions,
  comboLayer,
  comboLayers,
  comboMask,
  comboOutput,
  comboTriggerCount,
  comboWithLayer,
  comboWithOutput,
  samePosition,
  toggleComboLayer,
} from "../../model/combos";
import { ComboLayerPicker } from "../keymap/ComboLayerPicker";
import { layerName } from "../layer-names";
import { useKeyText } from "../useKeyText";
import { useTerms } from "../terms";
import { behaviorOf, layerMetadataOf } from "../../model/wanted";

function TriggerChip({ action, onRemove }: { action: KeyAction; onRemove: () => void }) {
  const keyText = useKeyText();
  const glyph = keyText.glyph(action);
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-cap-edge bg-cap px-2 py-1 font-mono text-body text-cap-ink">
      {glyph.text || "·"}
      <button
        type="button"
        title="Remove trigger key"
        onClick={onRemove}
        className="cursor-pointer text-faint transition-colors duration-120 hover:text-danger"
      >
        <CloseIcon size={10} />
      </button>
    </span>
  );
}

function PositionChip({
  position,
  keys,
  onRemove,
}: {
  position: MatrixPosition;
  keys: readonly KeyView[];
  onRemove: () => void;
}) {
  const key = keyAtPosition(keys, position);
  return (
    <span
      title={keyHoverTitle(key)}
      className="inline-flex items-center gap-1 rounded-md border border-cap-edge bg-cap px-2 py-1 font-mono text-body text-cap-ink"
    >
      {keyAddressLabel(key)}
      <button
        type="button"
        title="Remove trigger key"
        onClick={onRemove}
        className="cursor-pointer text-faint transition-colors duration-120 hover:text-danger"
      >
        <CloseIcon size={10} />
      </button>
    </span>
  );
}

export function CombosTab({
  nav,
  goBehavior,
}: {
  nav: ReactNode;
  goBehavior: () => void;
}) {
  const keyText = useKeyText();
  const { bundle, state, io } = useWorkbench();
  const term = useTerms();
  const caps = bundle.caps;
  // The keys one combo holds and the slots there are; this tab opens only where the keyboard has combos.
  const combos = useCapability("combos");
  const maxKeys = combos?.perSlot ?? 0;
  const cols = caps.num_cols;

  const [pickerOpen, setPickerOpen] = useState(false);
  const { sel, draft, setDraft, saved, editing, dirty, open, close, addNew, entries, hasFree } =
    useSlotEditor(state.want.combos, comboIsEmpty, emptyCombo, () => setPickerOpen(false));

  // Trigger capture reads actions from the combo's scoped layer, else the
  // default layer — that is the keymap the chord will be matched against.
  const captureLayer = draft ? (comboLayer(draft) ?? state.want.defaultLayer) : state.want.defaultLayer;
  const layerActions = state.want.layers[captureLayer];

  const toggleTrigger = (action: KeyAction) => {
    if (!draft || !comboIsActions(draft)) return;
    if (action === "No" || action === "Transparent") return;
    const combo = draft.Actions;
    const at = combo.actions.findIndex((a) => same(a, action));
    if (at >= 0) {
      setDraft({ Actions: { ...combo, actions: combo.actions.filter((_, i) => i !== at) } });
    } else if (combo.actions.length < maxKeys) {
      setDraft({ Actions: { ...combo, actions: [...combo.actions, action] } });
    }
  };

  const togglePosition = (position: MatrixPosition) => {
    if (!draft || comboIsActions(draft)) return;
    const combo = draft.Positions;
    const at = combo.positions.findIndex((candidate) => samePosition(candidate, position));
    if (at >= 0) {
      setDraft({
        Positions: { ...combo, positions: combo.positions.filter((_, index) => index !== at) },
      });
    } else if (combo.positions.length < maxKeys) {
      setDraft({ Positions: { ...combo, positions: [...combo.positions, position] } });
    }
  };

  const decorFor = (key: KeyView): KeyDecor => {
    const action = layerActions?.[key.row * cols + key.col];
    const glyph = action !== undefined ? keyText.glyph(action) : { text: "" };
    if (!glyph.text && key.label) {
      glyph.text = key.label;
      glyph.dim = true;
    }
    const isTrigger = editing && draft !== null && (comboIsActions(draft)
      ? action !== undefined && draft.Actions.actions.some((candidate) => same(candidate, action))
      : draft.Positions.positions.some((position) => samePosition(position, key)));
    return {
      glyph,
      inSelection: isTrigger,
      disabled:
        editing && draft !== null && comboIsActions(draft) &&
        (action === "No" || action === "Transparent"),
    };
  };

  const triggerCount = draft ? comboTriggerCount(draft) : 0;
  const full = editing && triggerCount >= maxKeys;

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3 max-lg:min-h-[380px]">
        {nav}
        <div className="flex items-center gap-3 px-1">
          {editing ? (
            <>
              <span className="text-body text-mute">
                {term("combo.capturePrompt")}
              </span>
              <Chip tone={full ? "accent" : "neutral"} className="tnum">
                {triggerCount} / {maxKeys} keys
              </Chip>
              <span className="tnum text-small text-faint">
                {term("combo.captureLayer", { layer: captureLayer, name: layerName(layerMetadataOf(state), captureLayer) })}
              </span>
            </>
          ) : (
            <span className="text-body text-faint">
              {term("combo.selectPrompt")}
            </span>
          )}
        </div>
        <BoardWell model={bundle.model}>
          <KeyboardCanvas
            model={bundle.model}
            className="h-full w-full"
            interactive={editing}
            decorFor={decorFor}
            onKeyPointerDown={(key) => {
              if (draft && comboIsActions(draft)) {
                const action = layerActions?.[key.row * cols + key.col];
                if (action !== undefined) toggleTrigger(action);
              } else {
                togglePosition({ row: key.row, col: key.col });
              }
            }}
          />
        </BoardWell>
      </div>

      <InspectorShell>
        <div className="flex items-center justify-between">
          <SectionLabel>{term("section.combos")}</SectionLabel>
          <span className="tnum text-small text-faint">
            {term("combo.slotsUsed", { used: state.want.combos.filter((c) => !comboIsEmpty(c)).length, capacity: combos?.slots ?? 0 })}
          </span>
        </div>

        <div className="mt-2 flex flex-col gap-1.5">
          {entries.length === 0 && (
            <div className="rounded-lg border border-line-soft bg-well/50 px-3 py-4 text-center text-body text-faint">
              {term("combo.empty")}
            </div>
          )}
          {entries.map(({ value: combo, index }) => (
            <button
              key={index}
              type="button"
              onClick={() => open(index)}
              className={cx(
                "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors duration-120",
                index === sel
                  ? "border-accent bg-accent-dim/25"
                  : "border-line bg-raised hover:border-line-strong",
              )}
            >
              <span className="min-w-0 flex-1 truncate font-mono text-body text-ink">
                {(() => {
                  const displayed = index === sel && draft ? draft : combo;
                  return comboIsActions(displayed)
                    ? displayed.Actions.actions.map((a) => keyText.glyph(a).text || "·").join(" + ") || "—"
                    : displayed.Positions.positions
                        .map((position) =>
                          keyAddressLabel(keyAtPosition(bundle.model.keys, position)),
                        )
                        .join(" + ") || "—";
                })()}
                <span className="mx-1.5 text-faint">→</span>
                {keyText.glyph(comboOutput(index === sel && draft ? draft : combo)).text || "·"}
              </span>
              {comboLayers(index === sel && draft ? draft : combo) !== undefined && (
                <Chip className="tnum shrink-0">
                  L{comboLayers(index === sel && draft ? draft : combo)?.join(",")}
                </Chip>
              )}
            </button>
          ))}
          <Button variant="outline" onClick={addNew} disabled={!hasFree || editing}>
            <PlusIcon size={12} />
            {hasFree ? term("combo.add") : term("combo.allFull")}
          </Button>
        </div>

        {editing && (
          <div className="mt-4 flex min-h-0 flex-col gap-3 border-t border-line-soft pt-3">
            <div>
              <div className="flex items-center justify-between gap-3">
                <SectionLabel>{term("combo.triggers")}</SectionLabel>
                <select
                  value={comboIsActions(draft) ? "actions" : "positions"}
                  onChange={(event) => {
                    const output = comboOutput(draft);
                    const layers = comboMask(draft);
                    setDraft(event.target.value === "actions"
                      ? { Actions: { actions: [], output, layers } }
                      : { Positions: { positions: [], output, layers } });
                    setPickerOpen(false);
                  }}
                  className="rounded-lg border border-line bg-well px-2 py-1 text-body text-ink"
                >
                  <option value="actions">{term("combo.matchActions")}</option>
                  <option value="positions">{term("combo.matchPositions")}</option>
                </select>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {triggerCount === 0 && (
                  <span className="text-body text-faint">Click keys on the board…</span>
                )}
                {comboIsActions(draft)
                  ? draft.Actions.actions.map((action, i) => (
                      <TriggerChip
                        key={i}
                        action={action}
                        onRemove={() => setDraft({
                          Actions: {
                            ...draft.Actions,
                            actions: draft.Actions.actions.filter((_, j) => j !== i),
                          },
                        })}
                      />
                    ))
                  : draft.Positions.positions.map((position, i) => (
                      <PositionChip
                        key={`${position.row}:${position.col}`}
                        position={position}
                        keys={bundle.model.keys}
                        onRemove={() => setDraft({
                          Positions: {
                            ...draft.Positions,
                            positions: draft.Positions.positions.filter((_, j) => j !== i),
                          },
                        })}
                      />
                    ))}
              </div>
              {comboIsActions(draft) && (
                <>
                  <button
                    type="button"
                    className="mt-1.5 cursor-pointer text-small text-faint underline underline-offset-2 transition-colors duration-120 hover:text-mute"
                    onClick={() => setPickerOpen((v) => !v)}
                  >
                    {pickerOpen ? "Hide picker" : "Add a trigger without a physical key…"}
                  </button>
                  {pickerOpen && (
                    <div className="mt-2">
                      <SlotPicker
                        numLayers={caps.num_layers}
                        onPick={(a) => {
                          toggleTrigger({ Single: a });
                          setPickerOpen(false);
                        }}
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            <ComboLayerPicker
              layers={comboLayers(draft)}
              numLayers={caps.num_layers}
              nameOf={(layer) => layerName(layerMetadataOf(state), layer)}
              onToggle={(layer) => setDraft(toggleComboLayer(draft, layer, caps.num_layers, state.uiLayer))}
              onEveryLayer={(on) => setDraft(comboWithLayer(draft, on ? undefined : state.uiLayer))}
            />

            <div className="text-small text-faint">
              {term("combo.window")}: {behaviorOf(state) ? `${behaviorOf(state)?.combo_timeout_ms} ms` : "—"} ·{" "}
              <button
                type="button"
                className="cursor-pointer underline underline-offset-2 transition-colors duration-120 hover:text-mute"
                onClick={goBehavior}
              >
                set in Layout properties
              </button>
            </div>

            <div>
              <SectionLabel>{term("combo.output")}</SectionLabel>
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2">
                <span className="font-mono text-ui text-ink">
                  {keyText.glyph(comboOutput(draft)).text || "unset"}
                </span>
              </div>
              {/* fixed-height frame: keeps the editor's internal scrolling from
                  collapsing against the save bar below */}
              <div className="mt-2 flex h-[360px] shrink-0 flex-col rounded-lg border border-line-soft bg-well/40 p-2.5">
                <ActionEditor
                  key={sel}
                  current={comboOutput(draft)}
                  numLayers={caps.num_layers}
                  onCommit={(output) => setDraft(comboWithOutput(draft, output))}
                />
              </div>
            </div>


            <div className="flex items-center gap-2 border-t border-line-soft pt-3">
              <Button
                variant="primary"
                className="flex-1"
                disabled={!dirty || triggerCount < 2 || comboOutput(draft) === "No"}
                onClick={() => io.setSlot("combos", sel, structuredClone(draft))}
              >
                {term("combo.save")}
              </Button>
              <Button
                variant="danger"
                title="Delete this combo (frees the slot)"
                disabled={saved !== null && comboIsEmpty(saved)}
                onClick={() => {
                  io.setSlot("combos", sel, emptyCombo());
                  close();
                }}
              >
                <TrashIcon size={13} />
              </Button>
              <Button variant="ghost" onClick={close}>
                Close
              </Button>
            </div>
            {editing && triggerCount === 1 && (
              <div className="text-small text-warn">{term("combo.minTriggers")}</div>
            )}
          </div>
        )}
      </InspectorShell>
    </>
  );
}

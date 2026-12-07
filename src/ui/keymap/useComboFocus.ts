// The combo open in Focus Mode and what can be done to it: add or remove a
// key, change its action or layers, finish, or discard it. Each change is
// written at once, like a key edit. A combo stored once per layer is one
// combo: its first change stores it once, on all its layers, which frees the
// copies' slots. The canvas pill and the combo editor below the keyboard share
// this.

import type { KeyAction } from "../../model/action-types";
import {
  comboAsOne,
  comboIsEmpty,
  comboLayer,
  comboLayers,
  comboNeeds,
  comboTriggerCount,
  comboTwins,
  comboWithLayer,
  comboWithOutput,
  newPositionCombo,
  toggleComboKey,
  toggleComboLayer,
} from "../../model/combos";
import { emptyCombo } from "../../model/slots";
import { comboTitle, labelAt } from "../../model/behavior-labels";
import { showToast } from "../messages/store";
import { useWorkbench } from "../state";
import { useCapability } from "../use-capabilities";

export function useComboFocus() {
  const { bundle, state, dispatch, io } = useWorkbench();
  const maxKeys = useCapability("combos")?.perSlot ?? 0;
  const index = state.selection?.type === "combo" ? state.selection.index : null;
  if (index === null) return null;

  const numLayers = bundle.caps.num_layers;
  const stored = state.want.combos[index];
  const inUse = stored !== undefined && !comboIsEmpty(stored);
  const asOne = inUse ? comboAsOne(state.want.combos, index, numLayers, emptyCombo()) : [{ slot: index, combo: newPositionCombo() }];
  const combo = asOne[0].combo;
  const copies = asOne.length - 1;
  /** The change, in this slot; a combo still stored once per layer becomes one combo first. */
  const write = async (next: typeof combo) => {
    if (copies === 0) return io.setSlot("combos", index, next);
    const result = await io.apply("set_combos", { combos: asOne.map((entry) => (entry.slot === index ? { slot: index, combo: next } : entry)) });
    if (result.ok) showToast(`${copies} combo ${copies === 1 ? "slot" : "slots"} freed: this combo is now stored once, on all its layers`);
    return result;
  };
  const close = () => dispatch({ type: "select", selection: null });
  /** The layer the combo's keys are shown on: its own, else the one in view. */
  const layer = comboLayer(combo) ?? state.uiLayer;

  return {
    index,
    /** Its name, else C and its slot. */
    title: comboTitle(state.labels, index),
    combo,
    maxKeys,
    keys: comboTriggerCount(combo),
    needs: comboNeeds(combo),
    twins: comboTwins(state.want.combos, index),
    /** The combos with the same keys, as the app names them. */
    twinTitles: comboTwins(state.want.combos, index).map((twin) => comboTitle(state.labels, twin)),
    /** The layers it works on, lowest first; undefined when it works on every layer. */
    layers: comboLayers(combo),
    layer,

    toggle(key: { row: number; col: number }, action: KeyAction) {
      const result = toggleComboKey(combo, key, action, maxKeys);
      if (result.ok) return void write(result.combo);
      showToast(
        result.reason === "full"
          ? `Key not added: a combo has at most ${maxKeys} keys`
          : "Key not added: it does nothing on this layer, and this combo matches what keys do",
      );
    },
    setOutput: (output: KeyAction) => write(comboWithOutput(combo, output)),
    /** Turn one layer on or off; ticking every layer is every layer. */
    toggleLayer: (one: number) => write(toggleComboLayer(combo, one, numLayers, state.uiLayer)),
    /** Every layer, or only the layer in view. */
    setEveryLayer: (on: boolean) => write(comboWithLayer(combo, on ? undefined : state.uiLayer)),

    /** Close Focus Mode. A combo left without keys is removed, so it does not hold a slot unseen. */
    done() {
      if (stored && !comboIsEmpty(stored) && comboTriggerCount(stored) === 0) {
        void io.setSlot("combos", index, emptyCombo());
        showToast("Empty combo removed");
      }
      close();
    },

    /** Remove the combo; the toast can put it back. */
    discard() {
      close();
      if (!inUse) return;
      const before = asOne.map(({ slot }) => ({ slot, combo: state.want.combos[slot], name: labelAt(state.labels, "combos", slot)?.name ?? "" }));
      void io.apply("set_combos", { combos: asOne.map(({ slot }) => ({ slot, combo: emptyCombo() })) });
      showToast("Combo discarded", { action: { label: "Undo", run: () => void io.apply("set_combos", { combos: before }) } });
    },
  };
}

export type ComboFocus = NonNullable<ReturnType<typeof useComboFocus>>;

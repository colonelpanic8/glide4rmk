// The panel below the keyboard while a combo is open in Focus Mode, as in
// GLIDE: the combo's action as slots (On Tap, On Hold) and the layers it works
// on; the tabs fill the active slot. Its keys are picked on the canvas.

import { useEffect, useState } from "react";
import type { Action } from "../../model/action-types";
import { comboOutput } from "../../model/combos";
import { planSlotWrites, putSlot, slotsOf, swapSlots, withProfile, type Slot } from "../../model/key-slots";

import { layerName } from "../layer-names";
import { useWorkbench } from "../state";
import { keyFace } from "../keyface/keyFace";
import { useFaceContext } from "../keyface/useFaceContext";
import { OtherBehaviors } from "./OtherBehaviors";
import { EditorHeading, EditorPanel } from "./EditorPanel";
import { useEditorTabs, type EditorTab } from "./editorTabs";
import { PickKey } from "./PickKey";
import { isTapPattern, type Pick } from "./pickKey";
import { SlotList } from "./SlotList";
import { ProfileSelect } from "./ProfileSelect";
import { SwitchLayer, type LayerKind } from "./SwitchLayer";
import { ComboLayerPicker } from "./ComboLayerPicker";
import type { ComboFocus } from "./useComboFocus";
import { useKeyText } from "../useKeyText";
import { layerMetadataOf } from "../../model/wanted";

function LayerChoice({ focus }: { focus: ComboFocus }) {
  const { bundle, state } = useWorkbench();
  return (
    <ComboLayerPicker
      layers={focus.layers}
      numLayers={bundle.caps.num_layers}
      nameOf={(layer) => layerName(layerMetadataOf(state), layer)}
      onToggle={(layer) => void focus.toggleLayer(layer)}
      onEveryLayer={(on) => void focus.setEveryLayer(on)}
    />
  );
}

export function ComboEditor({ focus, size }: { focus: ComboFocus; size: number }) {
  const keyText = useKeyText();
  const { state } = useWorkbench();
  const faceContext = useFaceContext();
  const tabs = useEditorTabs(false);
  const [tab, setTab] = useState<EditorTab>("pick");
  const [slot, setSlot] = useState<Slot>("tap");
  useEffect(() => setSlot("tap"), [focus.index]);

  const output = comboOutput(focus.combo);
  const slots = slotsOf(output);
  const put = (target: Slot, value: Action | null) => {
    // A combo's action is a plain binding: no morse entry, so the plan is at most one write.
    const [write] = planSlotWrites(output, putSlot(slots, target, value), [], new Map()) ?? [];
    if (write?.kind === "key") void focus.setOutput(write.binding);
  };
  // "Transparent" and a tap pattern are the whole output; anything else fills the slot.
  const fill = (value: Pick) =>
    value === "Transparent" || isTapPattern(value) ? void focus.setOutput(value) : put(slot, value);
  const pickLayer = (kind: LayerKind, target: number) => {
    if (kind === "HoldTap") {
      put("hold", { LayerOn: target } as Action);
      setSlot("tap");
      return;
    }
    fill({ [kind]: target } as unknown as Action);
  };

  const side = (
    <>
      <EditorHeading
        glyph={keyFace(output, state.want.morse, faceContext)}
        title={`Combo ${focus.title}`}
        detail={`${focus.keys} of ${focus.maxKeys} keys pressed together`}
        onDone={focus.done}
        doneLabel="Done editing this combo"
      />
      {slots.kind === "slots" ? (
        <SlotList
          slots={slots}
          active={slot}
          offerDoubleTap={false}
          doubleTapVia={null}
          gear={null}
          onSelect={setSlot}
          onSwap={(from, to) => {
            const next = swapSlots(slots, from, to);
            const [write] = next ? (planSlotWrites(output, next, [], new Map()) ?? []) : [];
            if (write?.kind === "key") void focus.setOutput(write.binding);
            setSlot(to);
          }}
          onClear={(target) => {
            if (target !== "tap") setSlot("tap");
            put(target, null);
          }}
        />
      ) : (
        <p className="text-body leading-relaxed text-mute">
          {keyText.describe(output)}. Edit it under Every action, or pick an action to replace it.
        </p>
      )}
      {slots.kind === "slots" && slots.hold !== null && (
        <ProfileSelect value={slots.profile} onChange={(profile) => void focus.setOutput(withProfile(output, profile))} />
      )}
      <LayerChoice focus={focus} />
    </>
  );

  return (
    <EditorPanel size={size} side={side} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "pick" && <PickKey onPick={fill} disabled={false} />}
      {tab === "layer" && <SwitchLayer onPick={pickLayer} disabled={false} />}
      {tab === "behaviors" && <OtherBehaviors onPick={fill} current={output} />}
    </EditorPanel>
  );
}

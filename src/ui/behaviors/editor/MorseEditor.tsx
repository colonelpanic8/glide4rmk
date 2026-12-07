// The tap pattern (morse) editor in the editor shell (ADR 0020): the entry's
// timing first, then one card per pattern of taps and holds with what it does,
// drawn as a key face so the patterns read at a glance. A pattern's picker
// opens on its action (its tab, scrolled to it, bordered) and fills the pane:
// the window keeps the shell's size, and the keys get the room.

import { useState } from "react";
import type { Action, Morse } from "../../../model/action-types";
import { emptyMorse } from "../../../model/slots";
import { labelAt } from "../../../model/behavior-labels";
import { same } from "../../../model/deep-equal";
import { MAX_MORSE_ELEMENTS, elementsToPattern, morsePatternGlyph, patternElements, type MorseElement } from "../../../model/morse";
import { morseProblem, withNewPattern, withoutPattern, withPattern, withPatternAction, withPatternActionsSwapped } from "../../../model/morse-draft";
import { useWorkbench } from "../../state";
import { useCapability } from "../../use-capabilities";
import { termFor, useTerms, useWording } from "../../terms";
import { useKeyText } from "../../useKeyText";
import { Button, SectionLabel } from "../../kit";
import { BehaviorPicker } from "./BehaviorPicker";
import { morseProfileSummary } from "../../morse-profile";
import { LIBRARY_KINDS } from "../library";
import type { BehaviorFocus } from "../focus";
import { EditorShell, type EditorCard } from "./EditorShell";
import { TimingFields } from "./TimingFields";
import { ActionCap } from "./ActionCap";
import { useApply } from "./useApply";

function PatternEditor({
  index,
  elements,
  action,
  onElements,
  onAction,
}: {
  index: number;
  elements: MorseElement[];
  action: Action;
  onElements: (next: MorseElement[]) => void;
  onAction: (next: Action) => void;
}) {
  const term = useTerms();
  const keyText = useKeyText();
  const full = elements.length >= MAX_MORSE_ELEMENTS;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="min-h-9 flex-1 rounded-lg border border-line bg-well px-3 py-1.5 font-mono text-title tracking-wide text-accent">{morsePatternGlyph(elementsToPattern(elements))}</span>
        <Button disabled={elements.length <= 1} reason="A pattern needs a tap or a hold" onClick={() => onElements(elements.slice(0, -1))} aria-label="Remove the last">
          ⌫
        </Button>
      </div>
      <div className="flex gap-1.5">
        <Button className="flex-1" disabled={full} reason={`At most ${MAX_MORSE_ELEMENTS}`} onClick={() => onElements([...elements, "tap"])}>
          ● Tap
        </Button>
        <Button className="flex-1" disabled={full} reason={`At most ${MAX_MORSE_ELEMENTS}`} onClick={() => onElements([...elements, "hold"])}>
          ▬ Hold
        </Button>
      </div>
      <SectionLabel>{term("morse.does")}</SectionLabel>
      <BehaviorPicker value={action} text={keyText.label(action) || term("action.none")} follow={`pattern${index}`} onPick={(pick) => onAction(pick as Action)} />
    </div>
  );
}

export function MorseEditor({ focus, onClose }: { focus: BehaviorFocus; onClose: () => void }) {
  const { state } = useWorkbench();
  const wording = useWording();
  const term = useTerms();
  const keyText = useKeyText();
  const slot = focus === "new" ? null : focus;
  const original: Morse = slot === null ? emptyMorse() : (state.want.morse[slot] ?? emptyMorse());
  const ownName = slot === null ? "" : (labelAt(state.labels, "morse", slot)?.name ?? "");
  const [draft, setDraft] = useState<Morse>(() => (slot === null ? withNewPattern(emptyMorse()) : structuredClone(original)));
  const [name, setName] = useState(ownName);
  const [selected, setSelected] = useState(slot === null ? "p0" : "timing");
  const apply = useApply("morse", slot);
  const one = termFor(LIBRARY_KINDS.morse.one, wording);
  const max = useCapability("behaviors.morse")?.perSlot ?? 0;

  const remove = (index: number) => {
    setDraft(withoutPattern(draft, index));
    setSelected("timing");
  };
  const cards: EditorCard[] = [
    { id: "timing", title: term("morse.timing"), sub: morseProfileSummary(draft.profile) },
    ...draft.actions.map(([pattern, action], index) => ({
      id: `p${index}`,
      title: (
        <span className="flex items-center gap-2.5">
          <ActionCap action={action} size="lg" />
          <span className="flex min-w-0 flex-col">
            <span className="font-mono text-title tracking-wide text-accent">{morsePatternGlyph(pattern)}</span>
            <span className="truncate text-small font-normal text-mute">{keyText.label(action) || term("action.none")}</span>
          </span>
        </span>
      ),
      onRemove: () => remove(index),
      swap: true,
    })),
  ];
  const index = selected.startsWith("p") ? Number(selected.slice(1)) : -1;
  const entry = draft.actions[index];

  return (
    <EditorShell
      subtitle={slot === null ? `New ${one.toLowerCase()}` : `${one} ${slot}`}
      name={name}
      onName={setName}
      namePlaceholder={slot === null ? one : `${one} ${slot}`}
      cards={cards}
      selected={entry ? selected : "timing"}
      onSelect={setSelected}
      add={{
        label: "Add pattern",
        disabled: draft.actions.length >= max,
        reason: `At most ${max} patterns fit`,
        onClick: () => {
          setDraft(withNewPattern(draft));
          setSelected(`p${draft.actions.length}`);
        },
      }}
      dirty={slot === null || name.trim() !== ownName || !same(draft, original)}
      problem={morseProblem(draft, max)}
      onApply={() => apply(draft, name)}
      onClose={onClose}
      onSwap={(from, to) => setDraft(withPatternActionsSwapped(draft, Number(from.slice(1)), Number(to.slice(1))))}
    >
      {entry ? (
        <PatternEditor
          key={index}
          index={index}
          elements={patternElements(entry[0])}
          action={entry[1]}
          onElements={(elements) => setDraft(withPattern(draft, index, elements))}
          onAction={(action) => setDraft(withPatternAction(draft, index, action))}
        />
      ) : (
        <TimingFields value={draft.profile} onChange={(profile) => setDraft({ ...draft, profile })} />
      )}
    </EditorShell>
  );
}

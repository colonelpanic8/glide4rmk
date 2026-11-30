// The fork editor in the editor shell (ADR 0020), as GLIDE's mod-morph
// builder: one sentence, "When you press [key] with [Shift] held, it sends
// [this], otherwise [that]" (ForkSentence), with each key a key face that opens
// the picker below it, and the modifiers as chips. The cards are the same three
// keys and More conditions (LEDs, mouse buttons, what stops it, what it keeps).

import { useState } from "react";
import type { Action, Fork, KeyAction } from "../../../model/action-types";
import { emptyFork } from "../../../model/slots";
import { labelAt } from "../../../model/behavior-labels";
import { same } from "../../../model/deep-equal";
import { forkProblem, heldGroups } from "../../../model/fork-draft";
import { useWorkbench } from "../../state";
import { termFor, useTerms, useWording } from "../../terms";
import { useKeyText } from "../../useKeyText";
import { SectionLabel } from "../../kit";
import { SlotPicker } from "../../keymap/SlotPicker";
import type { Pick } from "../../keymap/pickKey";
import { ModGrid } from "../../keymap/ModGrid";
import { StateBitsEditor } from "../../advanced/bits";
import { modifierLook } from "../../keyface/modifiers";
import { LIBRARY_KINDS } from "../library";
import type { BehaviorFocus } from "../focus";
import { EditorShell, type EditorCard } from "./EditorShell";
import { ActionCap } from "./ActionCap";
import { FORK_PARTS, ForkSentence, type ForkPart } from "./ForkSentence";
import { useApply } from "./useApply";

/** What the picker shows for a fork's key or output: one action, Same as layer
 *  below or a tap pattern; null for a binding it has no tile for (a tap-hold). */
function pickOf(binding: KeyAction): Pick | null {
  if (binding === "No" || binding === "Transparent") return binding;
  if (typeof binding !== "object") return null;
  if ("Single" in binding) return binding.Single;
  if ("Morse" in binding) return { Morse: binding.Morse };
  return null;
}

export function ForkEditor({ focus, onClose }: { focus: BehaviorFocus; onClose: () => void }) {
  const { bundle, state } = useWorkbench();
  const wording = useWording();
  const term = useTerms();
  const keyText = useKeyText();
  const slot = focus === "new" ? null : focus;
  const original: Fork = slot === null ? emptyFork() : (state.forks[slot] ?? emptyFork());
  const ownName = slot === null ? "" : (labelAt(state.labels, "forks", slot)?.name ?? "");
  const [draft, setDraft] = useState<Fork>(() => structuredClone(original));
  const [name, setName] = useState(ownName);
  const [selected, setSelected] = useState<string>("trigger");
  const apply = useApply("forks", slot);
  const one = termFor(LIBRARY_KINDS.forks.one, wording);
  const held = heldGroups(draft.match_any).map(({ group }) => modifierLook(group, keyText.os).word).join(" or ");

  const cards: EditorCard[] = [
    ...FORK_PARTS.map(({ id, term: label }) => ({
      id,
      title: (
        <span className="flex items-center gap-2.5">
          <ActionCap binding={draft[id]} size="lg" />
          <span className="flex min-w-0 flex-col">
            <span>{term(label)}</span>
            <span className="truncate text-small font-normal text-mute">
              {id === "positive_output" ? `${keyText.glyph(draft[id]).text || term("action.none")}${held ? ` · ${held}` : ""}` : keyText.glyph(draft[id]).text || term("action.none")}
            </span>
          </span>
        </span>
      ),
    })),
    { id: "more", title: term("fork.more") },
  ];
  const part = FORK_PARTS.find((entry) => entry.id === selected)?.id ?? null;
  const edit = setDraft;
  const setPart = (target: ForkPart, action: Action) => edit({ ...draft, [target]: { Single: action } });

  return (
    <EditorShell
      subtitle={slot === null ? `New ${one.toLowerCase()}` : `${one} ${slot}`}
      name={name}
      onName={setName}
      namePlaceholder={slot === null ? one : `${one} ${slot}`}
      cards={cards}
      selected={selected}
      onSelect={setSelected}
      dirty={slot === null || name.trim() !== ownName || !same(draft, original)}
      problem={forkProblem(draft)}
      onApply={() => apply(draft, name)}
      onClose={onClose}
    >
      <ForkSentence fork={draft} selected={part} onSelect={setSelected} onChange={edit} />
      {part ? (
        <>
          {pickOf(draft[part]) === null && (
            <p className="text-small text-mute">{term("fork.wholeBinding", { binding: keyText.describe(draft[part]) })}</p>
          )}
          <SlotPicker
            key={part}
            numLayers={bundle.caps.num_layers}
            current={pickOf(draft[part])}
            fill
            onPick={(action) => setPart(part, action)}
            onWholeKey={(pick) => edit({ ...draft, [part]: pick })}
          />
        </>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <SectionLabel>{term("fork.match")}</SectionLabel>
            <StateBitsEditor value={draft.match_any} onChange={(match_any) => edit({ ...draft, match_any })} />
          </div>
          <div className="flex flex-col gap-2">
            <SectionLabel>{term("fork.suppress")}</SectionLabel>
            <StateBitsEditor value={draft.match_none} onChange={(match_none) => edit({ ...draft, match_none })} />
          </div>
          <div className="flex flex-col gap-2">
            <SectionLabel>{term("fork.keep")}</SectionLabel>
            <ModGrid mods={draft.kept_modifiers} onChange={(kept_modifiers) => edit({ ...draft, kept_modifiers })} />
          </div>
        </div>
      )}
    </EditorShell>
  );
}

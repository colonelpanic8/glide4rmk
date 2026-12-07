// The tap-hold profile editor in the editor shell (ADR 0020): its name, kept
// on the keyboard, its timing, and the keys that can make it a hold (GLIDE's
// hold-tap builder), applied together as one operation. A keyboard whose
// firmware keeps no such keys says so on that card; the window then fits the
// timing alone (`fit`).

import { useState } from "react";
import type { MatrixPosition, MorseProfile } from "../../../model/action-types";
import { emptyMorseProfile } from "../../../model/slots";
import { same } from "../../../model/deep-equal";
import { holdTriggerProblem, holdTriggersOf, sameKeys } from "../../../model/hold-triggers";
import { DEFAULT_TAP_HOLD_PROFILE } from "../../../model/morse";
import { profileNameProblem } from "../../../operations";
import { useWorkbench } from "../../state";
import { termFor, useTerms, useWording } from "../../terms";
import { useCapability } from "../../use-capabilities";
import { morseProfileSummary } from "../../morse-profile";
import { LIBRARY_KINDS } from "../library";
import type { BehaviorFocus } from "../focus";
import { EditorShell } from "./EditorShell";
import { HoldTriggerKeys } from "./HoldTriggerKeys";
import { useHoldKeysSummary } from "./holdKeysSummary";
import { TimingFields } from "./TimingFields";
import { useApply } from "./useApply";
import { morseProfilesOf } from "../../../model/wanted";
import { holdTriggerPositionsOf } from "../../../model/wanted";

type Card = "timing" | "keys";

export function ProfileEditor({ focus, onClose }: { focus: BehaviorFocus; onClose: () => void }) {
  const { state } = useWorkbench();
  const wording = useWording();
  const term = useTerms();
  const summary = useHoldKeysSummary();
  const keysTable = useCapability("behaviors.profiles.holdTriggers");
  const slot = focus === "new" ? null : focus;
  const entry = slot === null ? undefined : morseProfilesOf(state).find((profile) => profile.index === slot);
  const original: MorseProfile = entry?.profile ?? emptyMorseProfile();
  const table = holdTriggerPositionsOf(state);
  const [originalKeys] = useState<MatrixPosition[]>(() => (slot === null ? [] : holdTriggersOf(table, slot)));
  const [draft, setDraft] = useState<MorseProfile>(() => structuredClone(original));
  const [keys, setKeys] = useState<MatrixPosition[]>(originalKeys);
  const [name, setName] = useState(entry?.name ?? "");
  const [card, setCard] = useState<Card>("timing");
  const apply = useApply("profiles", slot);
  const one = termFor(LIBRARY_KINDS.profiles.one, wording);
  const others = morseProfilesOf(state).filter((profile) => profile.index !== slot).map((profile) => profile.name);
  const boardDefault = holdTriggersOf(table, DEFAULT_TAP_HOLD_PROFILE).length;
  const othersKeys = slot === null ? table.length : table.filter((position) => position.profile !== slot).length;
  const keysChanged = !sameKeys(keys, originalKeys);
  const problem = profileNameProblem(name, others) ?? (keysChanged ? holdTriggerProblem(table, slot ?? -1, keys, keysTable?.slots ?? null) : null);

  return (
    <EditorShell
      subtitle={slot === null ? `New ${one.toLowerCase()}` : `${one} ${slot}`}
      name={name}
      onName={setName}
      namePlaceholder="Name"
      cards={[
        { id: "timing", title: term("morse.timing"), sub: morseProfileSummary(draft) },
        { id: "keys", title: term("holdKeys.title"), sub: keysTable ? summary(keys, boardDefault) : term("holdKeys.unsupportedShort") },
      ]}
      selected={card}
      onSelect={(id) => setCard(id as Card)}
      dirty={slot === null || name.trim() !== (entry?.name ?? "") || !same(draft, original) || keysChanged}
      problem={problem}
      onApply={() => apply(draft, name, keysTable && keysChanged ? { holdTriggers: keys } : {})}
      onClose={onClose}
      fit={!keysTable}
    >
      {card === "timing" && <TimingFields value={draft} onChange={setDraft} />}
      {card === "keys" &&
        (keysTable ? (
          <HoldTriggerKeys profile={slot} keys={keys} onChange={setKeys} boardDefault={boardDefault} others={othersKeys} capacity={keysTable.slots} />
        ) : (
          <p className="text-body text-faint">{term("holdKeys.unsupported")}</p>
        ))}
    </EditorShell>
  );
}

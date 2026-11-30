// Paste copied combos (the Magic Clipboard, ADR 0046): each in a free combo
// slot, on its layers by name, with the behaviors it uses. A combo with the same
// keys and action already here means it came from this keyboard: it becomes a
// copy with the same keys, for the person to give other keys (the combo editor
// opens on it); several at once are refused there, as each copy needs its own
// keys. Otherwise a combo whose keys already do something on its layers is
// skipped and said. All or nothing, as one change. Pure.

import { clipObject } from "../model/clip";
import { COMBOS_CLIP_KIND, comboClipOf } from "../model/clip-groups";
import { comboIsEmpty, comboShape, comboTwins } from "../model/combos";
import { carried } from "./clip-behaviors";
import { clipComboName, layerMover, pastedCombo } from "./clip-layers";
import { withPastedName } from "./combos";
import { comboTitle } from "../model/behavior-labels";
import { boardMismatch, plural } from "./clip-words";
import { failed, type Operation } from "./types";

export const pasteCombos: Operation<{ text: string }> = {
  name: "paste_combos",
  description:
    "Adds copied combos in free combo slots, on their layers by name, with the behaviors they use; one still on this keyboard becomes a copy. Nothing when they do not fit.",
  inputs: [{ name: "text", kind: "string", description: "Combos as Copy writes them." }],
  run(image, { text }, facts) {
    const parsed = clipObject(text);
    const clip = parsed?.kind === COMBOS_CLIP_KIND && parsed.version === 1 ? comboClipOf(parsed) : null;
    if (!clip) return failed("The clipboard holds no combos.");
    const mismatch = boardMismatch(clip.board, facts.board, clip.combos.length === 1 ? "This combo was" : "These combos were");
    if (mismatch) return failed(mismatch);
    const carry = carried(image, facts, clip.behaviors, true);
    if (typeof carry === "string") return failed(`Nothing was pasted: ${carry}.`);
    const layers = layerMover(clip.layerNames, new Map(), carry.image);
    const pasted = clip.combos.map((clipped) => ({ label: clipped.label, name: clipComboName(clipped), combo: pastedCombo(clipped.combo, carry.change, layers) }));
    const here = (combo: NonNullable<(typeof pasted)[number]["combo"]>) => carry.image.combos.some((own) => !comboIsEmpty(own) && comboShape(own) === comboShape(combo));
    const own = pasted.filter(({ combo }) => combo !== null && here(combo));
    if (own.length > 0 && pasted.length > 1) {
      return failed("Paste combos one at a time into the keyboard they came from: each copy needs its own keys.");
    }

    const combos = [...carry.image.combos];
    const notes: string[] = [];
    const added: string[] = [];
    let labels = carry.labels;
    for (const { label, name, combo } of pasted) {
      if (combo === null) {
        notes.push(`Combo ${label} was skipped: none of its layers, or a layer it turns on, is on this keyboard.`);
        continue;
      }
      const free = combos.findIndex(comboIsEmpty);
      if (free < 0) return failed(`Nothing was pasted: there is no free combo slot for ${label || "a combo"}.`);
      combos[free] = combo;
      if (own.length === 0 && comboTwins(combos, free).length > 0) {
        combos[free] = carry.image.combos[free];
        notes.push(`Combo ${label} was skipped: its keys already do something on its layers.`);
        continue;
      }
      labels = withPastedName(labels, free, name);
      added.push(comboTitle(labels, free));
    }
    if (added.length === 0) return failed(`Nothing was pasted. ${notes.join(" ")}`);
    return { ok: true, image: { ...carry.image, combos }, labels, notes: [`Pasted ${plural(added.length, "combo")} (${added.join(", ")}).`, ...notes] };
  },
};

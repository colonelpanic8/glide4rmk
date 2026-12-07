// Guard's view of an image (ADR 0019): the layout `judgeChange` takes, read
// from a `KeyboardImage`, so any operation's result is judged like a key. Pure.

import type { GuardInput } from "../domain";
import { decodeMacros, macroActions } from "../model/macros";
import type { KeyboardImage } from "../sync/image";

export function guardInputOf(image: KeyboardImage, cols: number): GuardInput {
  const macros = decodeMacros(image.macroOps ?? []);
  return {
    defaultLayer: image.defaultLayer,
    metadata: image.metadata,
    source: {
      layers: image.layers,
      cols,
      combos: image.combos,
      morse: image.morse,
      forks: image.forks,
      macroCount: macros.length,
      macroActions: macros.map(macroActions),
      encoders: image.encoders,
      profileSlots: (image.morseProfiles ?? []).flatMap((entry) => (entry ? [entry.index] : [])),
      profileCount: image.morseProfiles?.length,
    },
  };
}

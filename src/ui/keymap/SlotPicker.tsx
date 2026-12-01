// The small action picker the advanced editors use for a slot (a tap-hold's
// tap or hold, a combo's output): Keys (Pick Key, compact), Mods (a modifier
// held) and Layers. ActionEditor.tsx uses its layer list too. The behavior
// editors have their own, BehaviorPicker (ui/behaviors/editor/).

import { useState } from "react";
import type { ReactNode } from "react";
import type { Action, ModifierCombination } from "../../model/action-types";
import { anyModifier } from "../labels";
import { modifierText } from "../keyface/modifiers";
import { useOs } from "../preferences";
import { ModGrid } from "./ModGrid";
import { noModifiers } from "../../model/slots";
import { Button, cx } from "../kit";
import { PickKey } from "./PickKey";
import { isTapPattern } from "./pickKey";
import { LAYER_ACTION_KINDS, layerAction, type LayerActionKind } from "./layer-kinds";
import { PICKED_TILE } from "./pickTiles";
import { useTerms } from "../terms";

function Keycap({
  children,
  onClick,
  title,
  active,
  wide,
}: {
  children: ReactNode;
  onClick: () => void;
  title?: string;
  active?: boolean;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cx(
        "flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-md border px-1.5 font-mono text-body",
        "transition-all duration-120 active:translate-y-px",
        wide && "px-2.5",
        active ? PICKED_TILE : "border-line bg-raised text-ink hover:border-line-strong hover:bg-hover",
      )}
    >
      {children}
    </button>
  );
}

export function LayerPicker({
  numLayers,
  onPick,
}: {
  numLayers: number;
  onPick: (action: Action) => void;
}) {
  const [kind, setKind] = useState<LayerActionKind>("LayerOn");
  const term = useTerms();
  const hint = term(LAYER_ACTION_KINDS.find((k) => k.id === kind)!.hint);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {LAYER_ACTION_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setKind(k.id)}
            className={cx(
              "cursor-pointer rounded-full border px-2.5 py-1 text-small font-medium transition-colors duration-120",
              kind === k.id
                ? "border-accent bg-accent-dim/40 text-accent"
                : "border-line text-mute hover:border-line-strong hover:text-ink",
            )}
          >
            {term(k.label)}
          </button>
        ))}
      </div>
      <div className="text-small text-faint">{hint}</div>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: numLayers }, (_, n) => (
          <Keycap key={n} wide onClick={() => onPick(layerAction(kind, n))}>
            L{n}
          </Keycap>
        ))}
      </div>
    </div>
  );
}

/** Mini action picker for the advanced editors' slots (a tap-hold's tap or
 *  hold, a combo's output) that commit a bare `Action`. The behavior editors
 *  use BehaviorPicker (ui/behaviors/editor/). */
export function SlotPicker({ numLayers, onPick }: { numLayers: number; onPick: (action: Action) => void }) {
  const [tab, setTab] = useState<"keys" | "mods" | "layers">("keys");
  const [mods, setMods] = useState<ModifierCombination>(noModifiers());
  const os = useOs();
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-line-soft bg-well/60 p-2.5">
      <div className="flex gap-1">
        {(["keys", "mods", "layers"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cx(
              "cursor-pointer rounded-md px-2 py-1 text-small font-medium capitalize transition-colors duration-120",
              tab === t ? "bg-raised text-ink" : "text-faint hover:text-mute",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "keys" && (
        <PickKey
          compact
          scope="slot"
          onPick={(pick) => {
            // A slot's picker offers actions only (pickKey.ts narrowTo).
            if (pick !== "Transparent" && !isTapPattern(pick)) onPick(pick);
          }}
        />
      )}
      {tab === "mods" && (
        <div className="flex flex-col gap-2.5">
          <ModGrid mods={mods} onChange={setMods} />
          <Button
            variant="primary"
            disabled={!anyModifier(mods)}
            onClick={() => onPick({ Modifier: mods })}
          >
            Use {modifierText(mods, os) || "modifier"}
          </Button>
        </div>
      )}
      {tab === "layers" && (
        <LayerPicker numLayers={numLayers} onPick={onPick} />
      )}
    </div>
  );
}

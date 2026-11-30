// The small action picker a behavior's slot uses (a tap-hold's tap or hold, a
// tap pattern's action, a fork's keys, a combo's output): Keys (Pick Key,
// compact), Mods (a modifier held) and Layers. It opens on the action being
// edited. Split from ActionEditor.tsx, which uses its layer list too.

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
import { isTapPattern, type Pick } from "./pickKey";
import { LAYER_ACTION_KINDS, layerAction, type LayerActionKind } from "./layer-kinds";
import { layerChoice } from "./pickCurrent";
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
  current = null,
}: {
  numLayers: number;
  onPick: (action: Action) => void;
  /** The layer switch being edited: it opens on its way, with its layer bordered. */
  current?: { kind: LayerActionKind; layer: number } | null;
}) {
  const [kind, setKind] = useState<LayerActionKind>(current?.kind ?? "LayerOn");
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
          <Keycap key={n} wide active={current?.kind === kind && current.layer === n} onClick={() => onPick(layerAction(kind, n))}>
            L{n}
          </Keycap>
        ))}
      </div>
    </div>
  );
}

/** Mini action picker for tap-hold slots — also reused by the advanced
 *  editors (morse pattern actions) that commit a bare `Action`. It opens on
 *  `current`: its tab, with its tile, modifiers or layer marked (give it a
 *  `key` per thing edited, so another one opens on its own). */
export function SlotPicker({
  numLayers,
  onPick,
  onWholeKey,
  current = null,
  fill = false,
}: {
  numLayers: number;
  onPick: (action: Action) => void;
  /** Where a whole key fits (a fork's key or output): Keys also offers Same as
   *  layer below and your tap patterns, and picking one comes here. */
  onWholeKey?: (pick: "Transparent" | { Morse: number }) => void;
  /** The value being edited: an action, or a whole key where one fits. */
  current?: Pick | null;
  /** As tall as its place (a behavior editor's pane), rather than capped. */
  fill?: boolean;
}) {
  const held = current !== null && typeof current === "object" && "Modifier" in current ? current.Modifier : null;
  const layer = layerChoice(current, "tap");
  const [tab, setTab] = useState<"keys" | "mods" | "layers">(held ? "mods" : layer ? "layers" : "keys");
  const [mods, setMods] = useState<ModifierCombination>(held ?? noModifiers());
  const os = useOs();
  return (
    <div className={cx("flex flex-col gap-2.5 rounded-lg border border-line-soft bg-well/60 p-2.5", fill && "min-h-0 flex-1")}>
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
          fill={fill}
          scope={onWholeKey ? "key" : "slot"}
          offer={onWholeKey ? { behaviors: true } : undefined}
          current={current}
          follow=""
          onPick={(pick) => {
            // A slot's picker offers actions only (pickKey.ts narrowTo); a whole key goes to its own place.
            if (pick === "Transparent" || isTapPattern(pick)) onWholeKey?.(pick);
            else onPick(pick);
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
        <LayerPicker numLayers={numLayers} onPick={onPick} current={layer && layer.kind !== "HoldTap" ? { kind: layer.kind, layer: layer.layer } : null} />
      )}
    </div>
  );
}

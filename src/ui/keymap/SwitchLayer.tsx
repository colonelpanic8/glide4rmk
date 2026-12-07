// Switch Layer, as in GLIDE: how the key switches (while held, hold layer and
// tap a key, next key only, toggle, switch to), then which layer. Never "make
// default": see layer-kinds.ts.

import { useState } from "react";

import { useWorkbench } from "../state";

import { layerName } from "../layer-names";

import { cx } from "../kit";
import { LAYER_KINDS, type LayerKind } from "./layer-kinds";
import { useTerms } from "../terms";
import { PICKED_TILE } from "./pickTiles";
import { layerMetadataOf } from "../../model/wanted";

export type { LayerKind } from "./layer-kinds";

/* ------------------------------------------------------------------ */
/* Switch Layer                                                        */
/* ------------------------------------------------------------------ */

export function SwitchLayer({
  onPick,
  disabled,
  current = null,
}: {
  onPick: (kind: LayerKind, layer: number) => void;
  disabled: boolean;
  /** How the slot being edited switches a layer now: it opens on that way, with the layer bordered. */
  current?: { kind: LayerKind; layer: number } | null;
}) {
  const { state } = useWorkbench();
  const term = useTerms();
  const [kind, setKind] = useState<LayerKind>(current?.kind ?? "LayerOn");
  const layers = (layerMetadataOf(state) ?? [])
    .map((metadata, index) => ({ index, occupied: metadata.occupied }))
    .filter((layer) => layer.occupied);
  return (
    <div inert={disabled} className={cx("flex flex-col gap-3", disabled && "pointer-events-none opacity-40")}>
      <div className="flex flex-wrap gap-1.5">
        {LAYER_KINDS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setKind(option.id)}
            className={cx(
              "cursor-pointer rounded-full border px-3 py-1 text-small font-semibold transition-colors",
              kind === option.id ? "border-accent bg-accent-dim/40 text-accent" : "border-line text-mute hover:text-ink",
            )}
          >
            {term(option.label)}
          </button>
        ))}
      </div>
      <p className="text-small text-faint">{term(LAYER_KINDS.find((option) => option.id === kind)!.hint)}</p>
      <div className="flex flex-wrap gap-1.5">
        {layers.map((layer) => (
          <button
            key={layer.index}
            type="button"
            aria-pressed={current?.kind === kind && current.layer === layer.index}
            onClick={() => onPick(kind, layer.index)}
            className={cx(
              "flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-body font-semibold text-ink transition-all hover:-translate-y-px",
              current?.kind === kind && current.layer === layer.index
                ? PICKED_TILE
                : "border-line bg-raised hover:border-line-strong hover:bg-hover",
            )}
          >
            <span className="font-mono text-caption text-faint">{layer.index}</span>
            {layerName(layerMetadataOf(state), layer.index)}
          </button>
        ))}
      </div>
    </div>
  );
}


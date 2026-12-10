// The layers a combo works on, as in GLIDE: a switch for every layer and a
// chip per layer, by name. Ticking every chip is the same as every layer.

import { cx, SectionLabel } from "../kit";
import { useTerms } from "../terms";

export function ComboLayerPicker({
  layers,
  numLayers,
  nameOf,
  onToggle,
  onEveryLayer,
}: {
  /** The layers it works on; undefined is every layer. */
  layers: readonly number[] | undefined;
  numLayers: number;
  nameOf: (layer: number) => string;
  onToggle: (layer: number) => void;
  onEveryLayer: (on: boolean) => void;
}) {
  const term = useTerms();
  const every = layers === undefined;
  return (
    <div className="flex flex-col gap-1.5" data-testid="combo-layers">
      <SectionLabel>Works on</SectionLabel>
      <label className="flex cursor-pointer items-center gap-2 text-body text-ink select-none">
        <input
          type="checkbox"
          checked={every}
          onChange={(event) => onEveryLayer(event.target.checked)}
          className="accent-(--color-accent)"
        />
        {term("combo.everyLayer")}
      </label>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: numLayers }, (_, layer) => {
          const on = every || layers.includes(layer);
          return (
            <button
              key={layer}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(layer)}
              className={cx(
                "cursor-pointer rounded border px-2 py-0.5 text-caption font-semibold transition-colors duration-120",
                on
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line-strong bg-raised text-mute hover:border-mute hover:text-ink",
              )}
            >
              {nameOf(layer)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

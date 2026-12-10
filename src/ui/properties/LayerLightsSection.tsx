// Layout properties' Layer lights tab (ADR 0068): every layer with how many
// keys it lights, and its actions: Clear… (clear_scene_cells on that layer;
// status lights stay), Copy to… another layer (copy_layer_lights) and Edit on
// the keys (the Keymap on that layer). Under them the budget all layers share
// and how layers light (LayerLightingSettings). Each change is one operation,
// one Undo step, judged by Guard; its message says where it went.

import { Button, SectionLabel } from "../kit";
import { useBusy, useWorkbench } from "../state";
import { useCapability } from "../use-capabilities";
import { useTerms } from "../terms";
import { layerName } from "../layer-names";
import { askConfirm, showToast } from "../messages/store";
import { RowMenu, useRowMenu, type MenuEntry } from "../RowMenu";
import type { IoWriteResult } from "../../workbench";
import { SceneBudgetLine } from "../lighting/SceneBudgetLine";
import { useWhereItGoes } from "../lighting/whereItGoes";
import { LayerLightingSettings } from "./LayerLightingSettings";
import { closeProperties } from "./store";
import { sceneBudget } from "../../model/lighting/scene-budget";
import { layerMetadataOf } from "../../model/wanted";

export function LayerLightsSection() {
  const { bundle, state, io, dispatch } = useWorkbench();
  const term = useTerms();
  const busy = useBusy().lightingBusy;
  const where = useWhereItGoes();
  const scenes = useCapability("lighting.scenes");
  const menu = useRowMenu<number>();
  if (!scenes) return null;

  const metadata = layerMetadataOf(state);
  const budget = sceneBudget(state.want.scenes, scenes.slots);
  const countOf = (layer: number) => budget.layers.find((entry) => entry.layer === layer)?.cells ?? 0;
  const builtOf = (layer: number) => state.compiledScenes.filter((cell) => cell.layer === layer).length;
  const nameOf = (layer: number) => layerName(metadata, layer);
  const layers = Array.from({ length: bundle.caps.num_layers }, (_, layer) => layer);

  const said = (result: IoWriteResult, done: string) => {
    if (result.ok) showToast(done, { tone: "ok" });
    else if (!result.guarded) showToast(`Nothing changed: ${result.message}`, { tone: "danger" });
  };

  const clear = async (layer: number) => {
    const yes = await askConfirm({
      title: term("rgb.clearLayerAsk", { layer: nameOf(layer) }),
      body: term("rgb.clearLayerBody", { count: countOf(layer) }),
      confirmLabel: term("rgb.clearLightsConfirm"),
      danger: true,
    });
    if (!yes) return;
    const result = await io.apply("clear_scene_cells", { layers: [layer] });
    said(result, term("rgb.cleared", { what: nameOf(layer), where: term(where("stored")) }));
  };

  const copy = async (from: number, to: number) => {
    const replaced = countOf(to);
    if (replaced > 0) {
      const yes = await askConfirm({
        title: term("rgb.copyAsk", { to: nameOf(to) }),
        body: term("rgb.copyBody", { to: nameOf(to), from: nameOf(from), count: replaced }),
        confirmLabel: "Replace",
        danger: true,
      });
      if (!yes) return;
    }
    const result = await io.apply("copy_layer_lights", { from, to });
    said(result, term("rgb.copied", { from: nameOf(from), to: nameOf(to), where: term(where("stored")) }));
  };

  const editOnKeys = (layer: number) => {
    closeProperties();
    dispatch({ type: "mode", mode: "keymap" });
    dispatch({ type: "uiLayer", layer });
  };

  const from = menu.at?.id;
  const targets: MenuEntry[] =
    from === undefined
      ? []
      : [
          { heading: term("rgb.copyToHeading", { layer: nameOf(from) }) },
          ...layers
            .filter((layer) => layer !== from)
            .map((layer) => ({
              id: `to-${layer}`,
              label: nameOf(layer),
              hint: countOf(layer) > 0 ? term("rgb.layerCount", { count: countOf(layer) }) : undefined,
            })),
        ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <SectionLabel>{term("rgb.eachLayer")}</SectionLabel>
        <SceneBudgetLine budget={budget} metadata={metadata} />
        <ul className="divide-y divide-line-soft rounded-xl border border-line">
          {layers.map((layer) => {
            const count = countOf(layer);
            const built = builtOf(layer);
            return (
              <li key={layer} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5" data-layer-lights={layer}>
                <span className="min-w-0 flex-[1_1_8rem]">
                  <span className="block truncate text-ui font-semibold text-ink">{nameOf(layer)}</span>
                  <span className="block truncate text-small text-mute tnum">
                    {count > 0 ? term("rgb.layerCount", { count }) : term("rgb.layerNone")}
                  </span>
                  {built > 0 && <span className="block truncate text-small text-faint">{term("rgb.compiled", { count: built })}</span>}
                </span>
                <span className="flex shrink-0 gap-1.5">
                  <Button variant="outline" className="px-2.5 py-1 text-small" onClick={() => editOnKeys(layer)}>
                    {term("rgb.editOnKeys")}
                  </Button>
                  {count > 0 && (
                    <>
                      <Button
                        variant="outline"
                        className="px-2.5 py-1 text-small"
                        disabled={busy || layers.length < 2}
                        data-action="copy"
                        onClick={(event) => menu.openFrom(event, layer)}
                      >
                        {term("rgb.copyTo")}
                      </Button>
                      <Button variant="outline" className="px-2.5 py-1 text-small" disabled={busy} data-action="clear" onClick={() => void clear(layer)}>
                        {term("rgb.clearEllipsis")}
                      </Button>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-col gap-2">
        <SectionLabel>{term("rgb.layerSettings")}</SectionLabel>
        <LayerLightingSettings />
      </div>
      {menu.at && from !== undefined && (
        <RowMenu
          x={menu.at.x}
          y={menu.at.y}
          label={term("rgb.copyToHeading", { layer: nameOf(from) })}
          items={targets}
          onAction={(id) => {
            menu.close();
            void copy(from, Number(id.slice(3)));
          }}
          onClose={menu.close}
        />
      )}
    </div>
  );
}

// Layout properties' RGB Overview (ADR 0068): the one Lights switch and
// brightness; what lights the keys, top source first, each with its state in
// plain words and one action that removes it or turns it off; and what the
// keyboard holds. Every action goes through io as its own tab writes it; a
// source's name opens the tab that holds it.

import type { ReactNode } from "react";
import { Button, SectionLabel } from "../kit";
import { useWorkbench } from "../state";
import { useCapabilities, useCapability } from "../use-capabilities";
import { useTerms } from "../terms";
import { askConfirm, showToast } from "../messages/store";
import { LightsPanel } from "../lighting/LightsPanel";
import { wireHsvCss } from "../lighting/decor";
import { SceneBudgetLine } from "../lighting/SceneBudgetLine";
import { useLightActions } from "../lighting/useLightActions";
import { useTryOut } from "../keymap/useTryOut";
import { openProperties, type PropertiesTab } from "./store";
import { layerShares, sceneBudget } from "../../model/lighting/scene-budget";
import { differentLights, ruleKeys } from "../../model/lighting/sources";
import { extensionLayersOf, extensionOf, layerMetadataOf, lightingStateOf } from "../../model/wanted";

function Source({ id, name, line, built, swatch, action, tab }: {
  id: string;
  name: string;
  /** The tab that holds this source, opened from its name. */
  tab?: PropertiesTab;
  /** Its state now, in plain words. */
  line: string;
  /** What the firmware has built in under it, which stays. */
  built?: string;
  swatch?: string;
  action?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5" data-source={id}>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-ui font-semibold text-ink">
          {tab ? (
            <button type="button" data-open-tab={tab} onClick={() => openProperties(tab)} className="cursor-pointer text-left hover:text-accent hover:underline">
              {name} ›
            </button>
          ) : (
            name
          )}
          {swatch && <span className="size-3 shrink-0 rounded-full border border-line" style={{ background: swatch }} />}
        </span>
        <span className="block truncate text-small text-mute">{line}</span>
        {built && <span className="block truncate text-small text-faint">{built}</span>}
      </span>
      {action}
    </li>
  );
}

function SourceButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button variant="outline" className="shrink-0 px-2.5 py-1 text-small" data-remove onClick={onClick}>
      {children}
    </Button>
  );
}

export function OverviewSection() {
  const { bundle, state, io } = useWorkbench();
  const term = useTerms();
  const capabilities = useCapabilities();
  const actions = useLightActions();
  const said = actions.said;
  const tryOut = useTryOut();
  const scenes = useCapability("lighting.scenes");
  const lighting = lightingStateOf(state);
  const extension = extensionOf(state);
  const overlay = extensionLayersOf(state)?.overlay;
  const metadata = layerMetadataOf(state);


  // Top first: each covers the ones below it.
  const sources: ReactNode[] = [];

  const rules = state.want.runtimeConditionalScenes;
  const builtRules = state.conditionalScenes.length;
  if (capabilities.has("lighting.rules") || builtRules > 0) {
    const keys = ruleKeys(rules);
    const what = term("rgb.status");
    const clear = async () => {
      const yes = await askConfirm({
        title: term("rgb.clearStatusAsk"),
        body: term("rgb.clearStatusBody", { rules: rules.length, keys }),
        confirmLabel: "Remove",
        danger: true,
      });
      if (yes) said(await io.apply("set_rules", { rules: [] }), "rgb.cleared", what, "stored");
    };
    sources.push(
      <Source
        key="status"
        id="status"
        name={what}
        tab="status"
        line={rules.length > 0 ? term("rgb.statusLine", { rules: rules.length, keys }) : "None"}
        built={builtRules > 0 ? term("rgb.compiled", { count: builtRules }) : undefined}
        action={rules.length > 0 && <SourceButton onClick={() => void clear()}>Clear…</SourceButton>}
      />,
    );
  }

  if (tryOut.offered) {
    const clear = () =>
      void tryOut.clear().then((result) => {
        if (!result.ok) showToast(term("tryOut.clearFailed"), { tone: "danger" });
      });
    sources.push(
      <Source
        key="tryOut"
        id="tryOut"
        name={term("rgb.tryOut")}
        line={tryOut.lit > 0 ? term("rgb.tryOutLine", { keys: tryOut.lit }) : "None"}
        action={tryOut.lit > 0 && <SourceButton onClick={clear}>Clear</SourceButton>}
      />,
    );
  }

  const builtCells = state.compiledScenes.length;
  if (scenes || builtCells > 0) {
    const budget = sceneBudget(state.want.scenes, scenes?.slots ?? 0);
    const layers = layerShares(budget, metadata);
    const what = term("rgb.layers");
    const clear = async () => {
      const yes = await askConfirm({
        title: term("rgb.clearLayersAsk"),
        body: term("rgb.clearLayersBody", { used: budget.used, layers }),
        confirmLabel: "Clear lights",
        danger: true,
      });
      if (yes) said(await io.apply("clear_scene_cells", {}), "rgb.cleared", what, "stored");
    };
    sources.push(
      <Source
        key="layers"
        id="layers"
        name={what}
        tab={scenes ? "layers" : undefined}
        line={budget.used > 0 ? term("rgb.layersLine", { used: budget.used, layers }) : "None"}
        built={builtCells > 0 ? term("rgb.compiled", { count: builtCells }) : undefined}
        action={budget.used > 0 && <SourceButton onClick={() => void clear()}>Clear…</SourceButton>}
      />,
    );
  }

  if (capabilities.has("lighting.extension") && extension) {
    const effects = bundle.extensionEffectNames;
    const nameOf = (index: number) => effects[index] ?? `Effect ${index}`;
    const on = extension.state.value > 0;
    const effect = nameOf(extension.state.effect);
    sources.push(
      <Source
        key="effect"
        id="effect"
        name="Effect"
        tab="effects"
        line={!on ? "Off" : overlay === undefined ? effect : term("rgb.withOverlay", { effect, overlay: nameOf(overlay) })}
        action={on && <SourceButton onClick={actions.turnOffEffect}>Turn off</SourceButton>}
      />,
    );
  }

  if (lighting) {
    const background = lighting.background;
    sources.push(
      <Source
        key="background"
        id="background"
        name="Background"
        tab="effects"
        line={background.enabled ? background.mode : "Off"}
        swatch={background.enabled ? wireHsvCss(background.hue, background.saturation, background.value) : undefined}
        action={background.enabled && <SourceButton onClick={actions.turnOffBackground}>Turn off</SourceButton>}
      />,
    );
  }

  const pool = scenes?.styles;
  const poolUsed = pool !== undefined ? differentLights(state.want.scenes) : 0;
  const otherHalf = state.device.otherHalf;

  return (
    <div className="flex flex-col gap-5">
      <LightsPanel />
      <div className="flex flex-col gap-2">
        <SectionLabel>{term("rgb.sources")}</SectionLabel>
        <ul className="divide-y divide-line-soft rounded-xl border border-line">{sources}</ul>
      </div>
      {(scenes || otherHalf) && (
        <div className="flex flex-col gap-1">
          <SectionLabel>{term("rgb.limits")}</SectionLabel>
          {scenes && (
            <SceneBudgetLine
              budget={sceneBudget(state.want.scenes, scenes.slots, scenes.styles)}
              metadata={metadata}
              showPool={false}
            />
          )}
          {scenes && pool !== undefined && (
            <div className={poolUsed > pool ? "text-small text-danger tnum" : "text-small text-faint tnum"} data-light-pool>
              {term("rgb.pool", { used: poolUsed, capacity: pool })}
            </div>
          )}
          {otherHalf && (
            <div className={otherHalf === "current" ? "text-small text-faint" : "text-small text-warn"} data-other-half-line={otherHalf}>
              {term(otherHalf === "current" ? "rgb.otherHalfCurrent" : otherHalf === "behind" ? "send.otherHalfBehind" : "send.otherHalfUnlinked")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

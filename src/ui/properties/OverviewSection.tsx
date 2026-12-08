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
import type { IoWriteResult } from "../../workbench";
import { LightsPanel } from "../lighting/LightsPanel";
import { wireHsvCss } from "../lighting/decor";
import { SceneBudgetLine } from "../lighting/SceneBudgetLine";
import { useWhereItGoes, type LightingChange } from "../lighting/whereItGoes";
import { useTryOut } from "../keymap/useTryOut";
import { rememberEffectsOn } from "./useEffectsDraft";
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
  const where = useWhereItGoes();
  const tryOut = useTryOut();
  const scenes = useCapability("lighting.scenes");
  const lighting = lightingStateOf(state);
  const extension = extensionOf(state);
  const overlay = extensionLayersOf(state)?.overlay;
  const metadata = layerMetadataOf(state);

  const said = (result: IoWriteResult, done: "rgb.cleared" | "rgb.turnedOff", what: string, change: LightingChange) => {
    if (result.ok) showToast(term(done, { what, where: term(where(change)) }), { tone: "ok" });
    else if (!result.guarded) showToast(`Nothing changed: ${result.message}`, { tone: "danger" });
  };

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
    const turnOff = () => {
      rememberEffectsOn(bundle.info.serial_number, extension.state.value);
      // Off is a value of 0, what the firmware's RGB toggle does; the effect on top is kept.
      io.setExtensionState({ ...extension.state, value: 0 }, [], overlay);
      said({ ok: true }, "rgb.turnedOff", "Effect", "controls");
    };
    sources.push(
      <Source
        key="effect"
        id="effect"
        name="Effect"
        tab="effects"
        line={!on ? "Off" : overlay === undefined ? effect : term("rgb.withOverlay", { effect, overlay: nameOf(overlay) })}
        action={on && <SourceButton onClick={turnOff}>Turn off</SourceButton>}
      />,
    );
  }

  if (lighting) {
    const background = lighting.background;
    const turnOff = () => {
      io.setLightingState({
        output_enabled: lighting.output_enabled,
        output_brightness: lighting.output_brightness,
        background: { ...background, enabled: false },
      });
      said({ ok: true }, "rgb.turnedOff", "Background", "controls");
    };
    sources.push(
      <Source
        key="background"
        id="background"
        name="Background"
        tab="effects"
        line={background.enabled ? background.mode : "Off"}
        swatch={background.enabled ? wireHsvCss(background.hue, background.saturation, background.value) : undefined}
        action={background.enabled && <SourceButton onClick={turnOff}>Turn off</SourceButton>}
      />,
    );
  }

  const pool = bundle.boardProfile?.build?.sceneEffects;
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
          {scenes && <SceneBudgetLine budget={sceneBudget(state.want.scenes, scenes.slots)} metadata={metadata} />}
          {scenes && pool !== undefined && (
            <div className="text-small text-faint tnum" data-light-pool>
              {term("rgb.pool", { used: differentLights(state.want.scenes), capacity: pool })}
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

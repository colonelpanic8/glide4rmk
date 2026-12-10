// "Why is this key lit?" in the key editor's Key lighting tab (ADR 0068, todo
// 64): every source that lights the selected key on the layer shown, top first
// (model/lighting/compositor.ts, keySources), each with the action that removes
// it from this key or turns it off: this key's status lights (set_rules without
// them), its try-out light (the overlay, outside the draft), its light on the
// layer (clear_scene_cells on that key; status lights stay), and the effect and
// the background, which go off on every key (as the Overview turns them off).
// What the firmware has built in says so and has no action.

import { Fragment, type ReactNode } from "react";
import { Button, SectionLabel } from "../kit";
import { useBusy, useWorkbench } from "../state";
import { useTerms } from "../terms";
import { showToast } from "../messages/store";
import { layerName } from "../layer-names";
import { effectColor, wireHsvCss } from "../lighting/decor";
import { useLightActions } from "../lighting/useLightActions";
import { useWhereItGoes } from "../lighting/whereItGoes";
import { keySources, type KeySource } from "../../model/lighting/compositor";
import { extensionOf, layerMetadataOf, lightingStateOf } from "../../model/wanted";

function Row({ kind, name, line, swatch, action }: { kind: KeySource["kind"]; name: string; line: string; swatch?: string; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2" data-key-source={kind}>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-body font-semibold text-ink">
          {name}
          {swatch && <span className="size-3 shrink-0 rounded-full border border-line" style={{ background: swatch }} />}
        </span>
        <span className="block truncate text-small text-mute">{line}</span>
      </span>
      {action}
    </li>
  );
}

export function WhyLit({ led, layer }: { led: number; layer: number }) {
  const { bundle, state, io } = useWorkbench();
  const term = useTerms();
  const busy = useBusy().lightingBusy;
  const actions = useLightActions();
  const where = useWhereItGoes();
  const lighting = lightingStateOf(state);
  const extension = extensionOf(state);
  const rules = state.want.runtimeConditionalScenes;
  const name = layerName(layerMetadataOf(state), layer);
  const sources = keySources(led, layer, {
    rules,
    builtInRules: state.conditionalScenes,
    overlay: state.applied,
    scenes: state.want.scenes,
    compiledScenes: state.compiledScenes,
    effectOn: (extension?.state.value ?? 0) > 0,
    backgroundOn: lighting?.background.enabled ?? false,
  });

  const button = (label: string, onClick: () => void, title?: string) => (
    <Button variant="outline" className="shrink-0 px-2.5 py-1 text-small" disabled={busy} title={title} data-remove onClick={onClick}>
      {label}
    </Button>
  );
  /** "Status lights removed from this key in the draft: press Send". */
  const removed = (what: string, place = term(where("stored"))) => showToast(term("rgb.keyCleared", { what, where: place }), { tone: "ok" });

  const rowOf = (source: KeySource): ReactNode => {
    switch (source.kind) {
      case "status": {
        const what = term("rgb.status");
        const remove = async () => {
          const result = await io.apply("set_rules", { rules: rules.filter((rule) => rule.cell.led_id !== led) });
          if (result.ok) removed(what);
          else actions.said(result, "rgb.cleared", what, "stored");
        };
        return <Row kind={source.kind} name={what} line={term("rgb.keyStatusLine", { count: source.count })} action={button("Remove", () => void remove())} />;
      }
      case "builtInStatus":
        return <Row kind={source.kind} name={term("rgb.builtInStatus")} line={term("rgb.compiled", { count: source.count })} />;
      case "tryOut": {
        const clear = () => {
          io.tryOut([], [led]);
          removed(term("rgb.tryOut"), term("rgb.onKeyboard"));
        };
        return <Row kind={source.kind} name={term("rgb.tryOut")} line={term("rgb.keyTryOutLine")} swatch={effectColor(source.effect)} action={button("Clear", clear)} />;
      }
      case "layer": {
        const what = term("rgb.layers");
        const remove = async () => {
          const result = await io.apply("clear_scene_cells", { layers: [layer], leds: [led] });
          if (result.ok) removed(what);
          else actions.said(result, "rgb.cleared", what, "stored");
        };
        return (
          <Row
            kind={source.kind}
            name={what}
            line={term("rgb.keyLayerLine", { layer: name })}
            swatch={effectColor(source.effect)}
            action={button("Remove", () => void remove())}
          />
        );
      }
      case "builtInLayer":
        return <Row kind={source.kind} name={term("rgb.builtInLayer")} line={term("rgb.keyBuiltInLine", { layer: name })} swatch={effectColor(source.effect)} />;
      case "effect":
        return (
          <Row
            kind={source.kind}
            name={term("rgb.effect")}
            line={bundle.extensionEffectNames[extension?.state.effect ?? -1] ?? term("rgb.effect")}
            action={button("Turn off", actions.turnOffEffect, term("rgb.everyKey"))}
          />
        );
      case "background": {
        const background = lighting!.background;
        return (
          <Row
            kind={source.kind}
            name={term("rgb.background")}
            line={background.mode}
            swatch={wireHsvCss(background.hue, background.saturation, background.value)}
            action={button("Turn off", actions.turnOffBackground, term("rgb.everyKey"))}
          />
        );
      }
    }
  };

  return (
    <div className="flex flex-col gap-1.5" data-why-lit>
      <SectionLabel>{term("rgb.why")}</SectionLabel>
      {sources.length === 0 ? (
        <p className="text-small text-mute">{term("rgb.whyNone")}</p>
      ) : (
        <>
          <p className="text-small leading-relaxed text-faint">{term("rgb.whyHelp")}</p>
          <ul className="divide-y divide-line-soft rounded-xl border border-line">
            {sources.map((source) => (
              <Fragment key={source.kind}>{rowOf(source)}</Fragment>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

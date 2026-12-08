// How an RGB Studio effect reaches the keyboard (ADR 0050): run as it is, as
// the firmware's effect program, where the keyboard runs one; or fitted to a
// layer's key lights, moving (each key breathing) or as one still frame.
// After Put it says what changed, with the way to Layer lights (todo 65).
// Where the firmware has no Custom effect it says so, and offers to turn the
// running effect off so the stored lights show alone; the effect on top stays.

import { useState } from "react";
import { layerName } from "../layer-names";
import { Button, Segmented } from "../kit";
import { showToast } from "../messages/store";
import { useWorkbench } from "../state";
import { useTerms } from "../terms";
import type { Studio } from "./useStudio";
import { extensionLayersOf, extensionOf, layerMetadataOf } from "../../model/wanted";
import { openProperties } from "./store";
import { rememberEffectsOn } from "./useEffectsDraft";
import { SceneBudgetLine } from "../lighting/SceneBudgetLine";
import { budgetWords } from "../lighting/budget-words";

const studioField = "rounded-lg border border-line bg-well px-2 py-1 text-body text-ink";

const percent = (fidelity: number) => `${Math.round(fidelity * 100)}% like the effect`;

function RunOnKeyboard({ studio }: { studio: Studio }) {
  const { state } = useWorkbench();
  const term = useTerms();
  const [busy, setBusy] = useState(false);
  const size = studio.program?.length ?? 0;
  const name = studio.effect?.label ?? "The effect";

  async function run() {
    setBusy(true);
    const result = await studio.run();
    setBusy(false);
    if (result.ok) showToast(term(state.batchMode ? "studio.ranDraft" : "studio.ran", { effect: name }), { tone: "ok" });
    else if (!result.guarded) showToast(result.message, { tone: "danger" });
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          variant="primary"
          disabled={busy || !studio.program || size > studio.programCapacity}
          reason={studio.program ? `The program is ${size} bytes; the keyboard takes ${studio.programCapacity}.` : "The effect has not been compiled."}
          onClick={() => void run()}
        >
          {term("studio.run")}
        </Button>
        {studio.program && studio.lights && (
          <span className="text-small text-faint">
            {size} of {studio.programCapacity} bytes · {percent(studio.lights.fidelity)}
          </span>
        )}
      </div>
      <p className="text-small leading-relaxed text-faint">{term("studio.runs")}</p>
    </div>
  );
}

function PutOnLayer({ studio }: { studio: Studio }) {
  const { state } = useWorkbench();
  const term = useTerms();
  const [busy, setBusy] = useState(false);
  /** What the last Put changed, said under the button until another Put. */
  const [done, setDone] = useState<string | null>(null);
  const metadata = layerMetadataOf(state);
  const target = layerName(metadata, studio.layer);
  const lit = studio.lights?.cells.length ?? 0;
  const tooMany = studio.noRoom;

  async function put() {
    const had = state.want.scenes.filter((cell) => cell.layer === studio.layer).length;
    setBusy(true);
    const result = await studio.put();
    setBusy(false);
    // Draft keeps it until Send; Live has sent it by now (ADR 0055).
    const said = state.batchMode ? "studio.putDraft" : "studio.put";
    const replaced = had > 0 ? term("studio.putReplaced", { count: had }) : "";
    if (result.ok) {
      const text = term(said, { effect: studio.effect?.label ?? "The effect", layer: target, count: lit, replaced });
      setDone(text);
      showToast(text, { tone: "ok" });
    } else if (!result.guarded) showToast(result.message, { tone: "danger" });
  }

  return (
    <>
      {studio.mode === "breathe" ? (
        <label className="flex items-center gap-2.5 text-body text-mute">
          <span className="w-24 shrink-0">Loop</span>
          <input
            type="number"
            min={0.1}
            max={60}
            step={0.05}
            value={studio.periodMs / 1000}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (next >= 0.1) studio.setPeriodMs(Math.round(next * 1000));
            }}
            className={`${studioField} w-20`}
          />
          <span className="text-small text-faint">s · {studio.periodFound ? "found in the effect" : "set by hand"}</span>
        </label>
      ) : (
        <label className="flex items-center gap-2.5 text-body text-mute">
          <span className="w-24 shrink-0">At</span>
          <input
            type="range"
            min={0}
            max={Math.max(studio.periodMs, studio.sampleMs)}
            step={studio.sampleMs}
            value={studio.stillAtMs}
            onChange={(e) => studio.setStillAtMs(Number(e.target.value))}
            className="min-w-0 flex-1 accent-(--color-accent)"
          />
          <span className="tnum w-10 shrink-0 text-right text-small text-faint">{(studio.stillAtMs / 1000).toFixed(2)}s</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <select value={studio.layer} onChange={(e) => studio.setLayer(Number(e.target.value))} className={studioField} aria-label="Layer">
          {Array.from({ length: studio.layers }, (_, index) => (
            <option key={index} value={index}>
              {layerName(metadata, index)}
            </option>
          ))}
        </select>
        <Button
          variant="primary"
          disabled={busy || !studio.lights || lit === 0 || tooMany}
          reason={!studio.lights ? "The effect has not been drawn yet." : lit === 0 ? "The effect lights no key." : studio.budget ? budgetWords(term, studio.budget, metadata, true) : ""}
          onClick={() => void put()}
        >
          Put on {target}
        </Button>
        {studio.lights && (
          <span className="text-small text-faint">
            {term("studio.lit", { count: lit })} · {percent(studio.lights.fidelity)}
          </span>
        )}
      </div>
      {done && (
        <div className="flex flex-wrap items-center gap-x-2 rounded-lg border border-line-soft bg-well px-3 py-2 text-small text-mute" data-put-done>
          <span className="min-w-0 flex-1">{done}</span>
          <button type="button" onClick={() => openProperties("layers")} className="cursor-pointer font-semibold text-accent hover:underline">
            {term("rgb.layers")} →
          </button>
        </div>
      )}
      {studio.budget && <SceneBudgetLine budget={studio.budget} metadata={metadata} after />}
      <p className="text-small leading-relaxed text-faint">{term("studio.replaces", { layer: target })}</p>
    </>
  );
}

/** "12 effects", "1 effect", "no effects". */
const effectCount = (count: number) => (count === 0 ? "no effects" : `${count} effect${count === 1 ? "" : "s"}`);

/** Where the firmware has no Custom effect: says so where Run would be, and
 *  offers to turn the running effect off, since stored lights are drawn over it. */
function NoCustomEffect({ effects }: { effects: number }) {
  const { bundle, state, io } = useWorkbench();
  const term = useTerms();
  const extension = extensionOf(state);
  const effectOn = extension !== null && extension.state.value > 0;

  function turnOff() {
    if (!extension) return;
    // Off is a value of 0, as RGB Effects' switch writes it, and the effect on
    // top is kept (todo 65); Draft keeps it for Send (ADR 0019).
    rememberEffectsOn(bundle.info.serial_number, extension.state.value);
    io.setExtensionState({ ...extension.state, value: 0 }, [], extensionLayersOf(state)?.overlay);
    showToast(term(state.batchMode ? "studio.effectOffDraft" : "studio.effectOffDone"), { tone: "ok" });
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line-soft bg-well p-2.5" data-no-custom-effect>
      <p className="text-small leading-relaxed text-mute">{term("studio.noCustom", { effects: effectCount(effects) })}</p>
      {effectOn && (
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" className="py-1" onClick={turnOff}>
            {term("studio.effectOff")}
          </Button>
          <span className="text-small text-faint">{term("studio.effectOffWhy")}</span>
        </div>
      )}
    </div>
  );
}

export function StudioOutput({ studio }: { studio: Studio }) {
  const term = useTerms();
  return (
    <div className="flex flex-col gap-3 border-t border-line-soft pt-3">
      {studio.effectsWithoutCustom !== null && <NoCustomEffect effects={studio.effectsWithoutCustom} />}
      <Segmented
        items={[
          ...(studio.canRun ? [{ value: "program" as const, label: term("studio.program") }] : []),
          ...(studio.canPut
            ? [
                { value: "breathe" as const, label: term("studio.moving") },
                { value: "still" as const, label: term("studio.still") },
              ]
            : []),
        ]}
        value={studio.mode}
        onChange={studio.setMode}
      />
      {studio.mode === "program" ? <RunOnKeyboard studio={studio} /> : <PutOnLayer studio={studio} />}
    </div>
  );
}

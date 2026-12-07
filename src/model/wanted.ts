// What you want, as the screens read it (ADR 0058). `state.want` is the image;
// these are the few places where its shape is not the screen's: layer names a
// keyboard may not keep, the used morse profiles, and the lighting reports,
// whose counters and names are the keyboard's and whose wanted values (on or
// off, brightness, background, wake layers, the effect, its parameters) are
// `want`'s. Pure.

import type { ExtensionParamSet, WorkbenchState } from "./workbench-state";
import type { TimingInput } from "./key-behavior";
import type { LayerMetadata } from "../session/types";
import type {
  BehaviorConfig,
  LightingControls,
  LightingExtension,
  LightingExtensionLayers,
  LightingLayerPolicy,
  LightingOutputModeState,
  LightingState,
  MacroOp,
  MorseHoldTriggerPosition,
  MorseProfileEntry,
} from "../vendor/rynk-wasm/rynk_wasm";

type State = Pick<WorkbenchState, "want">;

const NONE: never[] = [];

/** `make` remembered for its last inputs, so a screen that reads a selector
 *  twice gets the same object and its effects and memos do not run again. */
function remembered<A extends unknown[], R>(make: (...args: A) => R): (...args: A) => R {
  let last: { args: A; result: R } | null = null;
  return (...args: A) => {
    if (last && last.args.length === args.length && last.args.every((arg, i) => arg === args[i])) return last.result;
    const result = make(...args);
    last = { args, result };
    return result;
  };
}

/** The layer names you want; null when the keyboard keeps none. */
export const layerMetadataOf = ({ want }: State): LayerMetadata[] | null => (want.metadata.length > 0 ? want.metadata : null);

/** The morse (tap-hold) profiles you want, used slots only. */
export const morseProfilesOf = ({ want }: State): MorseProfileEntry[] => usedProfiles(want.morseProfiles);
const usedProfiles = remembered((slots: (MorseProfileEntry | null)[] | undefined): MorseProfileEntry[] =>
  slots ? slots.filter((entry): entry is MorseProfileEntry => entry !== null) : NONE);

/** What a key's timing is read from (`keyTiming`): the keys, tap patterns and profiles you want. */
export const timingInputOf = (state: State): TimingInput => ({ layers: state.want.layers, morse: state.want.morse, morseProfiles: morseProfilesOf(state) });

/** The positions that make a hold, as you want them; empty when the keyboard keeps none. */
export const holdTriggerPositionsOf = ({ want }: State): MorseHoldTriggerPosition[] => want.holdTriggerPositions ?? NONE;

/** The macro region as you want it; empty when it was not read. */
export const macroOpsOf = ({ want }: State): MacroOp[][] => want.macroOps ?? NONE;

/** The keyboard-wide timings you want; null when the keyboard has none. */
export const behaviorOf = ({ want }: State): BehaviorConfig | null => want.behavior ?? null;

/** How layer scenes combine, as you want it; null without layer scenes. */
export const scenePolicyOf = ({ want }: State): LightingLayerPolicy | null => want.layerPolicy ?? null;

/** The effect program you want; null when the firmware runs none. */
export const effectProgramOf = ({ want }: State): number[] | null => want.program ?? null;

/** The lighting state: the keyboard's counters with the controls you want. */
export const lightingStateOf = ({ want, lightingState }: Pick<WorkbenchState, "want" | "lightingState">): LightingState | null =>
  withControls(lightingState, want.lightingState);
const withControls = remembered((report: LightingState | null, wanted: WorkbenchState["want"]["lightingState"]) =>
  report && wanted ? { ...report, ...wanted } : report);

/** The output mode the keyboard reports, with the wake layers you want. */
export const outputModeOf = ({ want, lightingOutputMode }: Pick<WorkbenchState, "want" | "lightingOutputMode">): LightingOutputModeState | null =>
  withWakeMode(lightingOutputMode, want.wakeLayers);
const withWakeMode = remembered((report: LightingOutputModeState | null, wake: number) =>
  report && (report.wake_layers === wake ? report : { ...report, wake_layers: wake }));

/** The lighting controls, with the wake layers you want where the keyboard reports an output mode. */
export const lightingControlsOf = ({ want, lightingOutputMode, lightingControls }: Pick<WorkbenchState, "want" | "lightingOutputMode" | "lightingControls">): LightingControls =>
  withWakeControls(lightingControls, lightingOutputMode !== null, want.wakeLayers);
const withWakeControls = remembered((report: LightingControls, reported: boolean, wake: number) =>
  reported && report.wake_layers !== wake ? { ...report, wake_layers: wake } : report);

/** The extension the keyboard reports, with the effect you want. */
export const extensionOf = ({ want, lightingExtension }: Pick<WorkbenchState, "want" | "lightingExtension">): LightingExtension | null =>
  withEffect(lightingExtension, want.extension);
const withEffect = remembered((report: LightingExtension | null, wanted: WorkbenchState["want"]["extension"]) =>
  report && wanted && report.state !== wanted ? { ...report, state: wanted } : report);

/** The extension's layers, with the overlay effect you want. */
export const extensionLayersOf = ({ want, lightingExtensionLayers }: Pick<WorkbenchState, "want" | "lightingExtensionLayers">): LightingExtensionLayers | null =>
  withOverlay(lightingExtensionLayers, want.extensionOverlay);
const withOverlay = remembered((report: LightingExtensionLayers | null, wanted: number | null | undefined) =>
  report && wanted !== undefined && report.overlay !== (wanted ?? undefined) ? { ...report, overlay: wanted ?? undefined } : report);

/** Each read effect's parameters as the keyboard describes them, with the values you want. */
export const extensionParamsOf = ({ want, extensionParams }: Pick<WorkbenchState, "want" | "extensionParams">): ExtensionParamSet =>
  withParamValues(extensionParams, want.effectParams);
const withParamValues = remembered((extensionParams: ExtensionParamSet, values: Record<number, number[]> | undefined): ExtensionParamSet => {
  if (!values) return extensionParams;
  return Object.fromEntries(
    Object.entries(extensionParams).map(([effect, items]) => {
      const wanted = values[Number(effect)];
      return [effect, wanted ? items.map((item, index) => ({ ...item, value: wanted[index] ?? item.value })) : items];
    }),
  );
});

import { describe, expect, it } from "vitest";
import { testState } from "../test/state";
import {
  extensionParamsOf,
  layerMetadataOf,
  lightingStateOf,
  macroOpsOf,
  morseProfilesOf,
  outputModeOf,
} from "./wanted";

const LIGHTING = {
  revision: 3,
  output_enabled: true,
  output_brightness: 200,
  background: { enabled: false, hue: 0, saturation: 0, value: 0, speed: 0, mode: "Solid" as const },
  overlay_len: 0,
};

describe("what you want, as the screens read it", () => {
  it("has no layer names where the keyboard keeps none", () => {
    const none = testState();
    expect(layerMetadataOf(none)).toBeNull();
    expect(layerMetadataOf({ want: { ...none.want, metadata: [{ occupied: true, name: "Base" }] } })).toEqual([{ occupied: true, name: "Base" }]);
  });

  it("gives the used profile slots, the same list while they do not change", () => {
    const state = testState();
    const want = { ...state.want, morseProfiles: [null, { index: 1, name: "hrm", profile: {} as never }] };
    expect(morseProfilesOf({ want })).toEqual([{ index: 1, name: "hrm", profile: {} }]);
    expect(morseProfilesOf({ want })).toBe(morseProfilesOf({ want: { ...want } }));
    expect(macroOpsOf({ want: { ...want, macroOps: undefined } })).toEqual([]);
  });

  it("puts the wanted lighting values over the keyboard's report", () => {
    const state = testState({ state: { lightingState: LIGHTING } });
    const want = { ...state.want, lightingState: { output_enabled: false, output_brightness: 40, background: LIGHTING.background } };
    expect(lightingStateOf({ want, lightingState: LIGHTING })).toEqual({ ...LIGHTING, output_enabled: false, output_brightness: 40 });
    expect(lightingStateOf({ want: { ...want, lightingState: undefined }, lightingState: null })).toBeNull();
    const mode = { mode: "AlwaysOn", powered: true, wake_active: false, effective_enabled: true, wake_layers: 1 } as never;
    expect(outputModeOf({ want: { ...want, wakeLayers: 6 }, lightingOutputMode: mode })).toMatchObject({ wake_layers: 6, mode: "AlwaysOn" });
  });

  it("gives each read effect's parameters with the values you want", () => {
    const param = { name: "Size", min: 0, max: 10, default: 5, value: 5 } as never;
    const state = testState();
    expect(extensionParamsOf({ want: { ...state.want, effectParams: { 2: [9] } }, extensionParams: { 2: [param] } })).toEqual({
      2: [{ name: "Size", min: 0, max: 10, default: 5, value: 9 }],
    });
  });
});

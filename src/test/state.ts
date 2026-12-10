// One test state: every test that needs a `WorkbenchState` builds it here, so a
// new state field is one edit. A test gives the slice of a bundle and of the
// state it is about; the rest is a neutral board (no keys, no lighting, no
// pointing), opened as the app opens a bundle (`initialWorkbenchState`). A real
// bundle (`openBundle`) can be given whole. Screens: `testWorkbench`
// (workbench.tsx); a running workbench: `withTestWorkbench` (harness.ts).

import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";
import type { KeyboardImage } from "../sync";
import { initialWorkbenchState, reportedParts } from "../workbench/initial-state";
import { keptWant } from "../workbench/draft/base";

/** Every field optional, all the way down; field names and types still checked. */
export type DeepPartial<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends ReadonlyArray<infer U>
    ? ReadonlyArray<DeepPartial<U>>
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export interface TestStateParts {
  bundle?: DeepPartial<ConnectedBundle>;
  state?: DeepPartial<WorkbenchState>;
}

/** A board with nothing on it: the defaults every override starts from. */
function neutralBundle(): Record<string, unknown> {
  return {
    session: { kind: "offline" },
    model: {
      name: "Test board",
      variantIndex: 0,
      bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
      keys: [],
      encoders: [],
      pointingDevices: [],
      zones: [],
      topologyRevision: 0,
    },
    topology: { leds: [], zones: [], zoneMemberships: [], revision: 0 },
    caps: {
      num_layers: 1,
      num_rows: 1,
      num_cols: 1,
      num_encoders: 0,
      max_combos: 0,
      max_morses: 0,
      max_patterns_per_key: 0,
      max_forks: 0,
      macro_space_size: 0,
      num_split_peripherals: 0,
      num_ble_profiles: 0,
      is_split: false,
    },
    build: null,
    lightingCaps: null,
    overlayReadSupported: false,
    layers: [[]],
    layerMetadata: null,
    pointingConfig: null,
    pointingCapabilities: null,
    currentLayer: 0,
    defaultLayer: 0,
    activeLayers: [0],
    layerStateComplete: true,
    battery: "Unavailable",
    peripheralBattery: "Unavailable",
    connection: null,
    maintenanceMode: null,
    splitTransport: null,
    lightingState: null,
    lightingOutputMode: null,
    overlay: [],
    sceneStatus: null,
    scenes: [],
    compiledSceneStatus: null,
    compiledScenes: [],
    conditionalScenes: [],
    lightingControls: { wake_layers: 0 },
    runtimeConditionalStatus: null,
    runtimeConditionalScenes: [],
    lightingExtension: null,
    lightingExtensionLayers: null,
    programCapacity: null,
    effectProgram: [],
    combos: [],
    morse: [],
    forks: [],
    macroOps: [],
    behavior: null,
    behaviorOptions: null,
    morseProfileCapacity: 0,
    morseProfiles: [],
    morseHoldTriggerPositionCapacity: 0,
    morseHoldTriggerPositions: [],
    autoMouseLayerCapacity: 0,
    autoMouseLayers: [],
    ledIndicator: null,
    modifierState: null,
  };
}

/** The bundle a test opens: the neutral board with `given` on top; caps and
 *  model merge their fields. */
export function testBundle(given: DeepPartial<ConnectedBundle> = {}): ConnectedBundle {
  const base = neutralBundle();
  const parts = given as Record<string, unknown>;
  return {
    ...base,
    ...parts,
    caps: { ...(base.caps as object), ...(parts.caps as object | undefined) },
    model: { ...(base.model as object), ...(parts.model as object | undefined) },
  } as unknown as ConnectedBundle; // the one cast: neutral defaults stand in for a board
}

/** The workbench state for a test: the bundle opened, with `state` on top. The
 *  device reports and the busy flags merge their fields, so a test names only
 *  the ones it needs. What you want is the opened image with the parts the
 *  lighting reports given hold, and the test's `want` on top. What the keyboard
 *  holds is what you want, with the parts of `base` the test gives on top: a
 *  test drafts a change by giving the base the old value. */
export function testState(parts: TestStateParts = {}): WorkbenchState {
  const initial = initialWorkbenchState(testBundle(parts.bundle));
  const overrides = parts.state as Partial<WorkbenchState> | undefined;
  // A field the state does not have is a mistake TypeScript misses when the
  // overrides are built apart from the call: say so instead of ignoring it.
  const unknown = Object.keys(overrides ?? {}).filter((field) => !(field in initial));
  if (unknown.length > 0) throw new Error(`testState: no state field ${unknown.join(", ")}; what you want goes in \`want\``);
  const opened = {
    ...initial,
    ...overrides,
    device: { ...initial.device, ...overrides?.device },
    busy: { ...initial.busy, ...overrides?.busy },
  };
  const want: KeyboardImage = { ...initial.want, ...reportedParts(opened), ...overrides?.want };
  const base: KeyboardImage = { ...want, ...overrides?.base };
  return { ...opened, base, want: keptWant(base, want) };
}

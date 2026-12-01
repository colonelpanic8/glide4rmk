// The session contract: what every RynkSession promises, whatever is on the
// other end (the simulated boards, a file, a real keyboard over USB or
// Bluetooth). The screens and the write path rely on these promises; a new
// board's firmware is checked against the same ones (todo 16).
//
// Each promise is a plain async check that throws on a broken promise, so the
// same list runs in the test suite on every simulated board
// (contract.test.ts) and by hand on a real keyboard: with
// `localStorage.setItem("rynk:contract", "1")`, a connected workbench puts
// `rynkContract()` on the page (read-only) and `rynkContract({ writes: true })`
// (writes, then puts back what it changed).

import type { DeviceCapabilities } from "../vendor/rynk-wasm/rynk_wasm";
import type { KeyAction } from "../model/action-types";
import { sameValue } from "../model/deep-equal";
import { isUnsupportedError } from "./unsupported";
import type { RynkSession } from "./types";

export interface ContractPromise {
  id: string;
  /** What it promises, as a sentence. */
  says: string;
  /** Writes to the keyboard (and puts back what it changed). */
  writes?: true;
  /** Whether it applies to a keyboard with these capabilities. */
  appliesTo?(caps: DeviceCapabilities): boolean;
  check(session: RynkSession, caps: DeviceCapabilities): Promise<void>;
}

function expect(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}

async function rejectsUnsupported(what: string, call: () => Promise<unknown>): Promise<void> {
  try {
    await call();
  } catch (error) {
    expect(isUnsupportedError(error), `${what} failed, but not as "unsupported": ${String(error)}`);
    return;
  }
  throw new Error(`${what} answered, though the keyboard says it lacks it`);
}

/** A key action no layout uses by chance, to see a write arrive. */
const PROBE_KEY = { Single: { Key: { Hid: "F24" } } } as unknown as KeyAction;

export const SESSION_CONTRACT: readonly ContractPromise[] = [
  {
    id: "capabilities-stable",
    says: "The capabilities read twice are the same: screens resolve them once, at connect.",
    async check(session, caps) {
      expect(sameValue(await session.device.capabilities(), caps), "the capabilities changed between two reads");
    },
  },
  {
    id: "keymap-shape",
    says: "The keymap has every layer the capabilities count, each rows × cols keys, row-major.",
    async check(session, caps) {
      const layers = await session.keymap.readAll();
      expect(layers.length === caps.num_layers, `${layers.length} layers read; the capabilities say ${caps.num_layers}`);
      for (const [index, layer] of layers.entries()) {
        expect(layer.layer === index, `layer ${index} is reported as layer ${layer.layer}`);
        expect(layer.actions.length === caps.num_rows * caps.num_cols, `layer ${index} has ${layer.actions.length} keys, not ${caps.num_rows * caps.num_cols}`);
      }
    },
  },
  {
    id: "layer-state",
    says: "The default and active layers are layers the keyboard has, and every layer has metadata.",
    async check(session, caps) {
      const state = await session.keymap.layerState();
      expect(state.defaultLayer >= 0 && state.defaultLayer < caps.num_layers, `default layer ${state.defaultLayer} is out of range`);
      for (let layer = 0; layer < caps.num_layers; layer++) await session.keymap.getLayerMetadata(layer);
    },
  },
  {
    id: "tables-sized",
    says: "The combo, morse and fork tables have exactly as many slots as the capabilities say.",
    async check(session, caps) {
      const sizes: Array<[string, number, () => Promise<unknown[]>]> = [
        ["combos", caps.max_combos, () => session.combos.readAll()],
        ["morse", caps.max_morses, () => session.morse.readAll()],
        ["forks", caps.max_forks, () => session.forks.readAll()],
      ];
      for (const [name, slots, read] of sizes) {
        if (slots === 0) continue;
        const table = await read();
        expect(table.length === slots, `${name}: ${table.length} slots read; the capabilities say ${slots}`);
      }
    },
  },
  {
    id: "encoders",
    says: "Every encoder the capabilities count can be read on every layer.",
    appliesTo: (caps) => caps.num_encoders > 0,
    async check(session, caps) {
      for (let layer = 0; layer < caps.num_layers; layer++) {
        for (let id = 0; id < caps.num_encoders; id++) await session.keymap.getEncoder(id, layer);
      }
    },
  },
  {
    id: "no-lighting-says-so",
    says: "A keyboard without lighting says so: its lighting reads fail as unsupported, never with made-up values.",
    appliesTo: (caps) => !caps.lighting_enabled,
    async check(session) {
      await rejectsUnsupported("lighting.state()", () => session.lighting.state());
      await rejectsUnsupported("lighting.scenes.readScenes()", () => session.lighting.scenes.readScenes());
    },
  },
  {
    id: "rows-round-trip",
    says: "A row written is read back as written, and no other row changes.",
    writes: true,
    async check(session, caps) {
      const layer = 0;
      const row = caps.num_rows - 1;
      const before = (await session.keymap.readAll())[layer].actions;
      const start = row * caps.num_cols;
      const written = before.slice(start, start + caps.num_cols);
      written[0] = PROBE_KEY;
      try {
        await session.keymap.setRows(layer, row, written);
        const after = (await session.keymap.readAll())[layer].actions;
        expect(sameValue(after.slice(start, start + caps.num_cols), written), "the row read back is not the row written");
        expect(sameValue(after.slice(0, start), before.slice(0, start)), "writing the last row changed another row");
      } finally {
        await session.keymap.setRows(layer, row, before.slice(start, start + caps.num_cols));
      }
    },
  },
  {
    id: "slots-round-trip",
    says: "A combo, morse or fork slot written is read back as written, and the others stay.",
    writes: true,
    async check(session, caps) {
      const tables = [
        { name: "combos", slots: caps.max_combos, ops: session.combos },
        { name: "morse", slots: caps.max_morses, ops: session.morse },
        { name: "forks", slots: caps.max_forks, ops: session.forks },
      ] as const;
      for (const { name, slots, ops } of tables) {
        if (slots < 2) continue;
        const before: unknown[] = await ops.readAll();
        const last = slots - 1;
        try {
          await (ops.set as (index: number, value: unknown) => Promise<void>)(last, before[0]);
          const after: unknown[] = await ops.readAll();
          expect(sameValue(after[last], before[0]), `${name}: slot ${last} does not read back as written`);
          expect(sameValue(after.slice(0, last), before.slice(0, last)), `${name}: writing slot ${last} changed another slot`);
        } finally {
          await (ops.set as (index: number, value: unknown) => Promise<void>)(last, before[last]);
        }
      }
    },
  },
  {
    id: "behavior-round-trip",
    says: "The behavior timing written is read back as written.",
    writes: true,
    async check(session) {
      const before = await session.behavior.get();
      const next = { ...before, combo_timeout_ms: before.combo_timeout_ms === 40 ? 41 : 40 };
      try {
        await session.behavior.set(next);
        expect((await session.behavior.get()).combo_timeout_ms === next.combo_timeout_ms, "the combo timeout does not read back as written");
      } finally {
        await session.behavior.set(before);
      }
    },
  },
  {
    id: "macros-round-trip",
    says: "The macro region written is read back as written.",
    writes: true,
    appliesTo: (caps) => caps.max_macros > 0 && caps.macros_writable,
    async check(session) {
      const before = await session.macros.read();
      await session.macros.write(before);
      expect(sameValue(await session.macros.read(), before), "the macro region does not read back as written");
    },
  },
];

export interface ContractResult {
  id: string;
  says: string;
  outcome: "kept" | "broken" | "skipped";
  message?: string;
}

/** Checks a session against the contract; writes only with `writes`, and puts back what it changed. */
export async function runContract(session: RynkSession, options: { writes?: boolean } = {}): Promise<ContractResult[]> {
  const caps = await session.device.capabilities();
  const results: ContractResult[] = [];
  for (const promise of SESSION_CONTRACT) {
    const { id, says } = promise;
    if ((promise.writes && !options.writes) || (promise.appliesTo && !promise.appliesTo(caps))) {
      results.push({ id, says, outcome: "skipped" });
      continue;
    }
    try {
      await promise.check(session, caps);
      results.push({ id, says, outcome: "kept" });
    } catch (error) {
      results.push({ id, says, outcome: "broken", message: error instanceof Error ? error.message : String(error) });
    }
  }
  return results;
}

/** Whether a connected workbench offers `rynkContract()` on the page: set by hand, never by the app. */
export function contractEnabled(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem("rynk:contract") === "1";
  } catch {
    return false;
  }
}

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
  /** Whether it applies to a keyboard with these capabilities (some ask the
   *  keyboard: pointing has no capability flag, only an answer or "unsupported"). */
  appliesTo?(caps: DeviceCapabilities, session: RynkSession): boolean | Promise<boolean>;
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

/** Whether a read answers, or fails as "unsupported"; any other failure is a broken promise. */
async function answers<T>(what: string, call: () => Promise<T>): Promise<{ value: T } | null> {
  try {
    return { value: await call() };
  } catch (error) {
    expect(isUnsupportedError(error), `${what} failed, but not as "unsupported": ${String(error)}`);
    return null;
  }
}

async function rejects(what: string, call: () => Promise<unknown>): Promise<void> {
  try {
    await call();
  } catch {
    return;
  }
  throw new Error(`${what} was accepted`);
}

/** Whether this keyboard answers for its pointing configuration (the capability's only sign). */
async function hasPointing(session: RynkSession): Promise<boolean> {
  return (await answers("pointing.get()", () => session.pointing.get())) !== null;
}

/** Whether the session reaches the keyboard over Bluetooth: switching profile would drop it. */
const overBluetooth = (session: RynkSession) => session.kind === "webbluetooth" || session.kind === "nativeble";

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
    id: "bluetooth-profiles",
    says: "The connection reports the Bluetooth profiles the capabilities count (then the dongle's, if any), the selected one among them; none without Bluetooth.",
    async check(session, caps) {
      expect(caps.ble_enabled || caps.num_ble_profiles === 0, `no Bluetooth, yet ${caps.num_ble_profiles} profiles counted`);
      const connection = await session.device.connectionStatus();
      const count = caps.num_ble_profiles + (caps.dongle_profile === undefined ? 0 : 1);
      expect(connection.ble.length === count, `${connection.ble.length} Bluetooth profiles reported; the capabilities count ${count}`);
      if (count > 0) expect(connection.selected >= 0 && connection.selected < count, `profile ${connection.selected} is selected, of ${count}`);
    },
  },
  {
    id: "lighting-tables-sized",
    says: "The scene and rule tables hold no more than the capacity they report, and say how many they hold; a key has at most one scene cell per layer; a keyboard without one fails its reads as unsupported.",
    async check(session, caps) {
      const scenes = await answers("lighting.scenes.sceneStatus()", () => session.lighting.scenes.sceneStatus());
      if (scenes && scenes.value.capacity > 0) {
        const cells = await session.lighting.scenes.readScenes();
        expect(cells.length === scenes.value.scene_len, `${cells.length} scene cells read; the status says ${scenes.value.scene_len}`);
        expect(cells.length <= scenes.value.capacity, `${cells.length} scene cells; the capacity is ${scenes.value.capacity}`);
        expect(cells.every((cell) => cell.layer < caps.num_layers), "a scene cell names a layer the keyboard does not have");
        const places = new Set(cells.map((cell) => `${cell.layer}:${cell.led_id}`));
        expect(places.size === cells.length, `${cells.length - places.size} scene cells name a key already lit on their layer`);
        const styles = await answers("lighting.scenes.sceneStyleStatus()", () => session.lighting.scenes.sceneStyleStatus());
        if (styles) {
          expect(styles.value.style_len <= styles.value.capacity, `${styles.value.style_len} scene styles; the pool capacity is ${styles.value.capacity}`);
          expect(styles.value.style_len <= cells.length, `${styles.value.style_len} scene styles for ${cells.length} cells`);
        }
      } else if (!scenes) {
        await rejectsUnsupported("lighting.scenes.readScenes()", () => session.lighting.scenes.readScenes());
        await rejectsUnsupported("lighting.scenes.sceneStyleStatus()", () => session.lighting.scenes.sceneStyleStatus());
      }
      const rules = await answers("lighting.conditionalScenes.status()", () => session.lighting.conditionalScenes.status());
      if (rules) {
        const table = await session.lighting.conditionalScenes.read();
        expect(table.length === rules.value.cell_len, `${table.length} rules read; the status says ${rules.value.cell_len}`);
        expect(table.length <= rules.value.capacity, `${table.length} rules; the capacity is ${rules.value.capacity}`);
      } else {
        await rejectsUnsupported("lighting.conditionalScenes.read()", () => session.lighting.conditionalScenes.read());
      }
      if (!caps.lighting_enabled) expect(!scenes && !rules, "a keyboard without lighting answered for a scene or rule table");
    },
  },
  {
    id: "other-half-said",
    says: "Asked about its other half's lights, a keyboard answers current, behind or unlinked, or says nothing; one in one piece says nothing, and one without lighting fails the read as unsupported.",
    async check(session, caps) {
      const answer = await answers("lighting.otherHalf()", () => session.lighting.otherHalf());
      if (!answer) {
        expect(!caps.lighting_enabled, "a keyboard with lighting failed to say anything of its other half");
        return;
      }
      const otherHalf = answer.value;
      expect(otherHalf === null || ["current", "behind", "unlinked"].includes(otherHalf), `the other half is "${String(otherHalf)}"`);
      if (!caps.is_split) expect(otherHalf === null, "a keyboard in one piece answered for another half");
    },
  },
  {
    id: "pointing-config",
    says: "A keyboard with pointing reads a configuration whose counts fit its lists; one without says so (unsupported), never a made-up configuration.",
    async check(session) {
      const read = await answers("pointing.get()", () => session.pointing.get());
      if (!read) return;
      const config = read.value;
      expect(config.device_count <= config.devices.length, `${config.device_count} pointing devices counted, ${config.devices.length} listed`);
      expect(config.override_count <= config.overrides.length, `${config.override_count} pointing overrides counted, ${config.overrides.length} listed`);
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
    id: "prior-idle-once",
    says: "The prior-idle time is one setting: the behavior timing and the behavior options report the same value.",
    async check(session) {
      const [timing, options] = await Promise.all([session.behavior.get(), session.behavior.options()]);
      expect(
        timing.morse_prior_idle_time_ms === options.morse_prior_idle_ms,
        `the timing says ${timing.morse_prior_idle_time_ms} ms and the options ${options.morse_prior_idle_ms} ms`,
      );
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
  {
    id: "bluetooth-switch",
    says: "Selecting another Bluetooth profile reads back as selected, and a profile past the last is refused; without Bluetooth, selecting one is refused. Not run over Bluetooth, whose link it would drop.",
    writes: true,
    appliesTo: (_, session) => !overBluetooth(session),
    async check(session, caps) {
      const before = await session.device.connectionStatus();
      if (caps.num_ble_profiles === 0) {
        await rejects("selecting Bluetooth profile 0 on a keyboard without one", () => session.device.switchBleProfile(0));
        return;
      }
      await rejects(`selecting Bluetooth profile ${before.ble.length}`, () => session.device.switchBleProfile(before.ble.length));
      if (caps.num_ble_profiles < 2) return;
      const other = before.selected === 0 ? 1 : 0;
      try {
        await session.device.switchBleProfile(other);
        expect((await session.device.connectionStatus()).selected === other, `profile ${other} does not read back as selected`);
      } finally {
        await session.device.switchBleProfile(before.selected);
      }
    },
  },
  {
    id: "pointing-round-trip",
    says: "The pointing configuration written back as read is read back unchanged, its revision moved on; only where the keyboard has pointing.",
    writes: true,
    appliesTo: (_, session) => hasPointing(session),
    async check(session) {
      const before = await session.pointing.get();
      const written = await session.pointing.set(before);
      expect(written.revision !== before.revision, "the revision did not move on after a write");
      const after = await session.pointing.get();
      const { revision: _was, ...kept } = before;
      const { revision: _now, ...read } = after;
      expect(sameValue(read, kept), "the pointing configuration does not read back as written");
      expect(after.revision === written.revision, "the revision read back is not the one the write answered");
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
    if ((promise.writes && !options.writes) || (promise.appliesTo && !(await promise.appliesTo(caps, session)))) {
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

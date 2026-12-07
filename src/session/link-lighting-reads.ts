// The lighting reads and writes that span many messages: paging a table
// pinned to a revision (retrying when it moves), staging an atomic replacement
// in chunks, and the readers of the overlay, the effect names and parameters
// and every generation of the rule table. Pure over a client; the session's
// queue holds them whole (link-lighting.ts).

import type {
  LightingCapabilities,
  LightingConditionalSceneCell,
  LightingAdvancedConditionalSceneCell,
  LightingExtendedConditionalSceneCell,
  LightingExtendedRuntimeConditionalScenesPage,
  LightingAdvancedRuntimeConditionalScenesPage,
  LightingExtension,
  LightingExtensionNameKind,
  LightingExtensionParam,
  LightingOverlayCell,
  LightingOverlayPage,
  LightingOverlayPageRequest,
  LightingRuntimeConditionalScenePageRequest,
  LightingRuntimeConditionalScenesPage,
  LightingRuntimeConditionalSceneStatus,
  LightingRuleStatus,
  LightingRulesPage,
  LightingState,
} from "../vendor/rynk-wasm/rynk_wasm";
import {
  RUNTIME_CONDITIONAL_SCENES,
  RUNTIME_EFFECTS_CONDITIONS,
  RUNTIME_LAYER_INDICATOR_CONDITIONS,
  RULES,
  hasLightingFeature,
} from "./lighting-features";
import { unsupported } from "./unsupported";
import { rulesFromWire } from "./lighting-rules";
import type { RuntimeLightingRule } from "./types";

export interface LightingPage<T> {
  topology_revision: number;
  total_count: number;
  items: T[];
}

interface ExtensionNamesClient {
  get_lighting_extension(): Promise<LightingExtension>;
  get_lighting_extension_names(request: {
    kind: LightingExtensionNameKind;
    offset: number;
  }): Promise<{ total: number; items: string[] }>;
}

interface ExtensionParamsClient {
  get_lighting_extension_params(request: {
    effect: number;
    offset: number;
  }): Promise<{ revision: number; total: number; items: LightingExtensionParam[] }>;
}

interface RuntimeConditionalClient {
  get_lighting_runtime_conditional_scene_status(): Promise<LightingRuntimeConditionalSceneStatus>;
  get_lighting_runtime_conditional_scenes(
    request: LightingRuntimeConditionalScenePageRequest,
  ): Promise<LightingRuntimeConditionalScenesPage>;
}

interface AdvancedRuntimeConditionalClient {
  get_lighting_advanced_runtime_conditional_scene_status(): Promise<LightingRuntimeConditionalSceneStatus>;
  get_lighting_advanced_runtime_conditional_scenes(
    request: LightingRuntimeConditionalScenePageRequest,
  ): Promise<LightingAdvancedRuntimeConditionalScenesPage>;
}

interface ExtendedRuntimeConditionalClient {
  get_lighting_extended_runtime_conditional_scene_status(): Promise<LightingRuntimeConditionalSceneStatus>;
  get_lighting_extended_runtime_conditional_scenes(
    request: LightingRuntimeConditionalScenePageRequest,
  ): Promise<LightingExtendedRuntimeConditionalScenesPage>;
}

interface RuntimeConditionalStatusClient {
  get_lighting_capabilities(): Promise<LightingCapabilities>;
  get_lighting_runtime_conditional_scene_status(): Promise<LightingRuntimeConditionalSceneStatus>;
  get_lighting_advanced_runtime_conditional_scene_status(): Promise<LightingRuntimeConditionalSceneStatus>;
  get_lighting_extended_runtime_conditional_scene_status(): Promise<LightingRuntimeConditionalSceneStatus>;
  get_lighting_rule_status?(): Promise<LightingRuleStatus>;
}

interface LightingRuleClient {
  get_lighting_rule_status(): Promise<LightingRuleStatus>;
  get_lighting_rules(request: LightingRuntimeConditionalScenePageRequest): Promise<LightingRulesPage>;
}

interface OverlayReadClient {
  get_lighting_state(): Promise<LightingState>;
  get_lighting_overlay(request: LightingOverlayPageRequest): Promise<LightingOverlayPage>;
}

/** A table whose pages are pinned to a lighting-state revision reported by a
 *  status endpoint: scenes and both runtime conditional tables share this
 *  shape and therefore one reader. */
interface PinnedTablePager<Cell> {
  status(): Promise<{ revision: number; total: number }>;
  page(request: { revision: number; offset: number }): Promise<{
    revision: number;
    total_count: number;
    items: Cell[];
  }>;
}

/** The begin/put-chunks/commit protocol every atomic table replacement
 *  follows; only the endpoint names differ. */
interface ChunkedReplace<Cell> {
  begin(expectedRevision: number, cellCount: number): Promise<{ id: number }>;
  put(transactionId: number, offset: number, cells: Cell[]): Promise<void>;
  commit(transactionId: number): Promise<LightingState>;
  abort(transactionId: number): Promise<void>;
}

const READ_ATTEMPTS = 3;

// The firmware rejects a stale-pinned request with a serialized LightingError
// naming the conflict (State- or TopologyRevisionConflict); reads that notice
// drift themselves throw the same marker so one predicate covers both.
function isRevisionConflict(error: unknown): boolean {
  return String(error).includes("RevisionConflict");
}

function isTransientReadError(error: unknown): boolean {
  const message = String(error);
  return (
    message.includes("response decode failed") ||
    message.includes("did not answer") ||
    message.includes("Transport") ||
    message.includes("transport") ||
    message.includes("link died")
  );
}

/** Compare-and-set against a revision: write under the revision `read`
 *  reports, and if the device says that revision has moved in the meantime,
 *  re-read once and try again before surfacing the conflict. */
export async function withRevisionRetry<T>(
  read: () => Promise<{ revision: number }>,
  write: (expectedRevision: number) => Promise<T>,
): Promise<T> {
  const current = await read();
  try {
    return await write(current.revision);
  } catch (error) {
    if (!isRevisionConflict(error)) throw error;
    return write((await read()).revision);
  }
}

/** One atomic table replacement, staged in chunk-sized pages under a pinned
 *  revision, with a best-effort abort so a failed stage never leaves a
 *  dangling transaction on the device. `onProgress` hears the cells not yet
 *  sent after each chunk; at 0 the commit, which stores them, is under way. */
export async function replaceInChunks<Cell>(
  transaction: ChunkedReplace<Cell>,
  expectedRevision: number,
  cells: Cell[],
  chunkCapacity: number,
  onProgress?: (left: number) => void,
): Promise<LightingState> {
  const step = Math.max(1, chunkCapacity);
  const { id } = await transaction.begin(expectedRevision, cells.length);
  try {
    onProgress?.(cells.length);
    for (let offset = 0; offset < cells.length; offset += step) {
      await transaction.put(id, offset, cells.slice(offset, offset + step));
      onProgress?.(Math.max(0, cells.length - offset - step));
    }
    return await transaction.commit(id);
  } catch (error) {
    await transaction.abort(id).catch(() => undefined);
    throw error;
  }
}

/** Retry a read whose pages are pinned to a revision the device may move
 *  underneath it. `read` is restarted from scratch on drift, and on transient
 *  transport faults when `transient` is set; anything else propagates. */
export async function retryOnDrift<T>(
  what: string,
  read: () => Promise<T>,
  { attempts = READ_ATTEMPTS, transient = false } = {},
): Promise<T> {
  let lastError: unknown;
  let onlyConflicts = true;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await read();
    } catch (error) {
      const conflict = isRevisionConflict(error);
      if (!conflict && !(transient && isTransientReadError(error))) throw error;
      lastError = error;
      onlyConflicts &&= conflict;
    }
  }
  throw new Error(
    onlyConflicts
      ? `${what} kept changing across ${attempts} read attempts`
      : `${what} read failed across ${attempts} attempts`,
    { cause: lastError },
  );
}

/** Read one coherent snapshot of a revision-pinned table: page under the
 *  revision the status reported, restarting from a fresh status if a mutation
 *  moves that revision mid-read. Order is preserved exactly — conditional
 *  rules compose in table order, so reordering them would change what the
 *  keyboard renders. */
export async function readPinnedTable<Cell>(
  what: string,
  pager: PinnedTablePager<Cell>,
  attempts = READ_ATTEMPTS,
): Promise<Cell[]> {
  return retryOnDrift(
    `${what} table`,
    async () => {
      // Request the status even for an empty table: besides pinning the
      // revision, it probes endpoint support on firmware without the surface.
      const status = await pager.status();
      const cells: Cell[] = [];
      while (cells.length < status.total) {
        const page = await pager.page({ revision: status.revision, offset: cells.length });
        if (page.revision !== status.revision || page.total_count !== status.total) {
          throw new Error(
            `StateRevisionConflict: ${what} table changed mid-read ` +
              `(${status.revision} -> ${page.revision})`,
          );
        }
        if (page.items.length === 0) {
          throw new Error(`${what} read stalled at cell ${cells.length} of ${status.total}`);
        }
        if (cells.length + page.items.length > status.total) {
          throw new Error(`${what} page exceeded advertised total ${status.total}`);
        }
        cells.push(...page.items);
      }
      return cells;
    },
    { attempts, transient: true },
  );
}

/** Read one coherent overlay snapshot, retrying if mutation or TTL expiry
 * invalidates the pinned lighting-state revision between pages. */
export async function readLightingOverlay(
  client: OverlayReadClient,
  attempts = READ_ATTEMPTS,
): Promise<LightingOverlayCell[]> {
  return retryOnDrift(
    "lighting overlay",
    async () => {
      const state = await client.get_lighting_state();
      const cells: LightingOverlayCell[] = [];
      let offset = 0;
      let firstPage = true;
      // Request one page even for an empty overlay. Besides returning the
      // empty snapshot, this probes endpoint support on older firmware.
      while (firstPage || offset < state.overlay_len) {
        firstPage = false;
        const page = await client.get_lighting_overlay({ revision: state.revision, offset });
        if (page.revision !== state.revision || page.total_count !== state.overlay_len) {
          throw new Error(
            `overlay page disagrees with pinned state ` +
              `(revision ${state.revision}, count ${state.overlay_len})`,
          );
        }
        if (offset >= state.overlay_len) {
          if (page.items.length !== 0) {
            throw new Error("empty overlay snapshot returned unexpected cells");
          }
          break;
        }
        if (page.items.length === 0 || offset + page.items.length > state.overlay_len) {
          throw new Error(`overlay page stalled or exceeded count at cell ${offset}`);
        }
        cells.push(...page.items);
        offset = cells.length;
      }
      if (cells.length !== state.overlay_len) {
        throw new Error(
          `overlay pagination ended at ${cells.length} of ${state.overlay_len} cells`,
        );
      }
      return cells;
    },
    { attempts },
  );
}

export async function readLightingExtensionNames(
  client: ExtensionNamesClient,
  kind: LightingExtensionNameKind,
  discovered?: LightingExtension,
): Promise<string[]> {
  const extension = discovered ?? (await client.get_lighting_extension());
  const total = kind === "Effects" ? extension.effect_count : extension.palette_count;
  const names: string[] = [];
  while (names.length < total) {
    const page = await client.get_lighting_extension_names({ kind, offset: names.length });
    if (page.total !== total) {
      throw new Error(`extension name list disagrees with discovery (${page.total} vs ${total})`);
    }
    if (page.items.length === 0) {
      throw new Error(`extension name read stalled at ${names.length} of ${total}`);
    }
    if (names.length + page.items.length > total) {
      throw new Error(`extension name page exceeded advertised total ${total}`);
    }
    names.push(...page.items);
  }
  return names;
}

/** Read one effect's whole parameter list. Unlike name pages these carry live
 * values pinned to the lighting-state revision, so a revision moving under the
 * read restarts it — the same rule the overlay read follows. */
export async function readLightingExtensionParams(
  client: ExtensionParamsClient,
  effect: number,
  attempts = READ_ATTEMPTS,
): Promise<LightingExtensionParam[]> {
  return retryOnDrift(
    "extension parameters",
    async () => {
      const params: LightingExtensionParam[] = [];
      let revision: number | null = null;
      let total: number | null = null;
      while (total === null || params.length < total) {
        const page = await client.get_lighting_extension_params({
          effect,
          offset: params.length,
        });
        if (revision === null) {
          revision = page.revision;
          total = page.total;
        } else if (page.revision !== revision) {
          throw new Error(
            `StateRevisionConflict: extension parameters changed mid-read ` +
              `(${revision} -> ${page.revision})`,
          );
        } else if (page.total !== total) {
          throw new Error(
            `extension parameter list disagrees with itself (${page.total} vs ${total})`,
          );
        }
        if (total === 0) break;
        if (page.items.length === 0) {
          throw new Error(`extension parameter read stalled at ${params.length} of ${total}`);
        }
        if (params.length + page.items.length > total) {
          throw new Error(`extension parameter page exceeded advertised total ${total}`);
        }
        params.push(...page.items);
      }
      return params;
    },
    { attempts },
  );
}

export async function readLightingRuntimeConditionalScenes(
  client: RuntimeConditionalClient,
  attempts = READ_ATTEMPTS,
): Promise<LightingConditionalSceneCell[]> {
  return readPinnedTable(
    "runtime conditional",
    {
      status: async () => {
        const status = await client.get_lighting_runtime_conditional_scene_status();
        return { revision: status.revision, total: status.cell_len };
      },
      page: (request) => client.get_lighting_runtime_conditional_scenes(request),
    },
    attempts,
  );
}

/** The extended table read. Same coherence rules; the cells additionally carry
 *  the connection and effects predicates the legacy endpoints omit. Reading a
 *  predicate-bearing table through the legacy pair and writing it back is what
 *  silently strips those predicates, so callers that can use this must. */
export async function readLightingAdvancedRuntimeConditionalScenes(
  client: AdvancedRuntimeConditionalClient,
  attempts = READ_ATTEMPTS,
): Promise<LightingAdvancedConditionalSceneCell[]> {
  return readPinnedTable(
    "runtime conditional",
    {
      status: async () => {
        const status = await client.get_lighting_advanced_runtime_conditional_scene_status();
        return { revision: status.revision, total: status.cell_len };
      },
      page: (request) => client.get_lighting_advanced_runtime_conditional_scenes(request),
    },
    attempts,
  );
}

export async function readLightingExtendedRuntimeConditionalScenes(
  client: ExtendedRuntimeConditionalClient,
  attempts = READ_ATTEMPTS,
): Promise<LightingExtendedConditionalSceneCell[]> {
  return readPinnedTable(
    "runtime conditional",
    {
      status: async () => {
        const status = await client.get_lighting_extended_runtime_conditional_scene_status();
        return { revision: status.revision, total: status.cell_len };
      },
      page: (request) => client.get_lighting_extended_runtime_conditional_scenes(request),
    },
    attempts,
  );
}

export async function readLightingRules(
  client: LightingRuleClient,
  attempts = READ_ATTEMPTS,
): Promise<RuntimeLightingRule[]> {
  let lastRevision: number | undefined;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const status = await client.get_lighting_rule_status();
    lastRevision = status.revision;
    const rules: RuntimeLightingRule[] = [];
    let restart = false;
    while (rules.length < status.rule_len) {
      const page = await client.get_lighting_rules({ revision: status.revision, offset: rules.length });
      if (page.revision !== status.revision) {
        restart = true;
        break;
      }
      if (page.total_count !== status.rule_len || page.offset !== rules.length) {
        throw new Error("lighting rule page metadata disagrees with the table status");
      }
      if (page.count === 0) {
        throw new Error(`lighting rule read stalled at ${rules.length} of ${status.rule_len}`);
      }
      const decoded = rulesFromWire(page.rules, page.count);
      if (decoded.length !== page.count || rules.length + decoded.length > status.rule_len) {
        throw new Error("lighting rule page decoded to an invalid rule count");
      }
      rules.push(...decoded);
    }
    if (!restart) return rules;
  }
  throw new Error(`StateRevisionConflict: lighting rules kept changing at revision ${lastRevision}`);
}

export async function readLightingRuntimeConditionalStatus(
  client: RuntimeConditionalStatusClient,
): Promise<LightingRuntimeConditionalSceneStatus> {
  const caps = await client.get_lighting_capabilities();
  if (hasLightingFeature(caps, RULES)) {
    if (client.get_lighting_rule_status === undefined) throw unsupported("lighting rules");
    const status = await client.get_lighting_rule_status();
    return {
      revision: status.revision,
      capacity: status.capacity,
      cell_len: status.rule_len,
      chunk_capacity: 1,
    };
  }
  if (!hasLightingFeature(caps, RUNTIME_CONDITIONAL_SCENES)) {
    throw unsupported("runtime conditional scenes");
  }
  return hasLightingFeature(caps, RUNTIME_LAYER_INDICATOR_CONDITIONS)
    ? client.get_lighting_advanced_runtime_conditional_scene_status()
    : hasLightingFeature(caps, RUNTIME_EFFECTS_CONDITIONS)
      ? client.get_lighting_extended_runtime_conditional_scene_status()
      : client.get_lighting_runtime_conditional_scene_status();
}

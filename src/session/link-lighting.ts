// The lighting surface over a link: the ops a session offers, and what they
// do across many messages. Each op runs whole in the session's queue (`run`);
// the readers that page or stage are in link-lighting-reads.ts.

import type {
  LightingCapabilities,
  LightingCompiledSceneStatus,
  LightingConditionalSceneCell,
  LightingConditionalSceneStatus,
  LightingExtension,
  LightingExtensionNameKind,
  LightingExtensionParam,
  LightingOutputModeState,
  LightingOverlayCell,
  LightingPageRequest,
  LightingPredicate,
  LightingRuntimeConditionalSceneStatus,
  LightingSceneCell,
  LightingSceneStatus,
  LightingSceneStyleStatus,
  LightingState,
  RynkClient,
} from "../vendor/rynk-wasm/rynk_wasm";
import type { CellProgress, LightingOps, LightingTopology, RuntimeLightingRule } from "./types";
import {
  COMPILED_CONDITIONAL_SCENES,
  COMPILED_LAYER_SCENES,
  EXTENSION_EFFECTS,
  LAYER_SCENES,
  OUTPUT_MODE,
  RUNTIME_EFFECTS_CONDITIONS,
  RUNTIME_LAYER_INDICATOR_CONDITIONS,
  RULES,
} from "./lighting-features";
import { programOps } from "./program-ops";
import { readOtherHalf } from "./other-half";
import {
  encodeRuleChunks,
  ruleFromAdvanced,
  ruleFromExtended,
  ruleFromLegacy,
  ruleToWire,
} from "./lighting-rules";
import {
  readLightingExtendedRuntimeConditionalScenes,
  readLightingAdvancedRuntimeConditionalScenes,
  readLightingExtensionNames,
  readLightingExtensionParams,
  readLightingOverlay,
  readLightingRules,
  readLightingRuntimeConditionalScenes,
  readLightingRuntimeConditionalStatus,
  readPinnedTable,
  replaceInChunks,
  retryOnDrift,
  withRevisionRetry,
  type LightingPage,
} from "./link-lighting-reads";

/** What the lighting ops need of the session: its client and its lighting capabilities, read once. */
export interface LightingLink {
  client: RynkClient;
  lightingCapabilities(): Promise<LightingCapabilities>;
  hasLightingFeature(flag: number): Promise<boolean>;
  /** Feature-gate before touching an endpoint: firmware predating it would
   *  reject the unknown request with an opaque protocol error, whereas this
   *  rejection is one `isUnsupportedError` recognizes. */
  requireLightingFeature(flag: number, what: string): Promise<void>;
}

export function lightingOps(link: LightingLink, run: <T>(operation: () => Promise<T>) => Promise<T>): LightingOps {
  const { client } = link;
  return {
    capabilities: () => run(() => link.lightingCapabilities()),
    state: () => run(() => client.get_lighting_state()),
    otherHalf: () => run(() => readOtherHalf(() => client.get_lighting_replica_status())),
    outputMode: () => run(() => readOutputMode(link)),
    setWakeLayers: (layers) => run(() => setLightingWakeLayers(link, layers)),
    topology: () => run(() => readTopology(link)),
    replaceOverlay: (cells) => run(() => replaceOverlayCells(link, cells)),
    clearOverlay: () =>
      run(() =>
        withRevisionRetry(
          () => client.get_lighting_state(),
          (expected_revision) => client.clear_lighting_overlay({ expected_revision }),
        ),
      ),
    readOverlay: () => run(() => readLightingOverlay(client)),
    setState: (state) =>
      run(() =>
        withRevisionRetry(
          () => client.get_lighting_state(),
          (expected_revision) => client.set_lighting_state({ expected_revision, state }),
        ),
      ),
    extension: () => run(() => readExtension(link)),
    extensionLayers: () => run(() => client.get_lighting_extension_layers()),
    extensionNames: (kind) => run(() => readExtensionNames(link, kind)),
    setExtensionState: (state) =>
      run(() =>
        withRevisionRetry(
          () => readExtension(link),
          (expected_revision) =>
            client.set_lighting_extension_state({ expected_revision, state }),
        ),
      ),
    setExtensionLayers: (overlay) =>
      run(() =>
        withRevisionRetry(
          () => client.get_lighting_extension_layers(),
          (expected_revision) =>
            client.set_lighting_extension_layers({ expected_revision, overlay }),
        ),
      ),
    extensionParams: (effect) => run(() => readExtensionParams(link, effect)),
    ...programOps(client, (operation) => run(operation)),
    setExtensionParam: (effect, index, value) =>
      run(() =>
        withRevisionRetry(
          () => client.get_lighting_state(),
          (expected_revision) =>
            client.set_lighting_extension_param({ expected_revision, effect, index, value }),
        ),
      ),
    scenes: {
      sceneStatus: () => run(() => readSceneStatus(link)),
      sceneStyleStatus: () => run(() => readSceneStyleStatus(link)),
      readScenes: () => run(() => readAllScenes(link)),
      replaceScenes: (cells, onProgress) => run(() => replaceSceneCells(link, cells, onProgress)),
      setLayerPolicy: (policy) =>
        run(() =>
          withRevisionRetry(
            () => readSceneStatus(link),
            (expected_revision) =>
              client.set_lighting_layer_policy({ expected_revision, policy }),
          ),
        ),
      compiledStatus: () => run(() => readCompiledSceneStatus(link)),
      readCompiledScenes: () => run(() => readAllCompiledScenes(link)),
      conditionalStatus: () => run(() => readConditionalSceneStatus(link)),
      readConditionalScenes: () => run(() => readAllConditionalScenes(link)),
    },
    conditionalScenes: {
      status: () => run(() => readRuntimeConditionalStatus(link)),
      read: () => run(() => readAllRuntimeConditionalScenes(link)),
      replace: (cells) => run(() => replaceRuntimeConditionalCells(link, cells)),
    },
  };
}

export function readTopology(link: LightingLink): Promise<LightingTopology> {
  // The pin is the capabilities record's own topology_revision, so each
  // attempt must fetch it fresh rather than from the session cache.
  return retryOnDrift("lighting topology", async () =>
    readTopologyAt(link, await link.client.get_lighting_capabilities()),
  );
}

export async function readTopologyAt(link: LightingLink, caps: LightingCapabilities): Promise<LightingTopology> {
  const revision = caps.topology_revision;
  return {
    revision,
    keys: await readPages(
      (r) => link.client.get_lighting_keys(r),
      revision,
      caps.logical_key_count,
    ),
    physicalKeys: await readPages(
      (r) => link.client.get_lighting_physical_keys(r),
      revision,
      caps.physical_key_count,
    ),
    leds: await readPages((r) => link.client.get_lighting_leds(r), revision, caps.led_count),
    routes: await readPages(
      (r) => link.client.get_lighting_routes(r),
      revision,
      caps.route_count,
    ),
    zones: await readPages(
      (r) => link.client.get_lighting_zones(r),
      revision,
      caps.zone_count,
    ),
    zoneMemberships: await readPages(
      (r) => link.client.get_lighting_zone_memberships(r),
      revision,
      caps.zone_membership_count,
    ),
  };
}

/** Assemble a topology-pinned list; a page under another revision aborts
 *  the read with the same marker the firmware uses for a stale pin. */
export async function readPages<T>(
  fetch: (request: LightingPageRequest) => Promise<LightingPage<T>>,
  revision: number,
  total: number,
): Promise<T[]> {
  const items: T[] = [];
  while (items.length < total) {
    const page = await fetch({ topology_revision: revision, offset: items.length });
    if (page.topology_revision !== revision || page.total_count !== total) {
      throw new Error(
        `TopologyRevisionConflict: lighting topology revision changed mid-read ` +
          `(${revision} -> ${page.topology_revision})`,
      );
    }
    if (page.items.length === 0) {
      throw new Error(`lighting topology page stalled at item ${items.length} of ${total}`);
    }
    items.push(...page.items);
  }
  return items;
}

export async function replaceOverlayCells(link: LightingLink, cells: LightingOverlayCell[]): Promise<LightingState> {
  const caps = await link.lightingCapabilities();
  const state = await link.client.get_lighting_state();
  return replaceInChunks(
    {
      begin: (expected_revision, cell_count) =>
        link.client.begin_lighting_overlay_replace({ expected_revision, cell_count }),
      put: (transaction_id, offset, chunk) =>
        link.client.put_lighting_overlay_chunk({ transaction_id, offset, cells: chunk }),
      commit: (transaction_id) => link.client.commit_lighting_overlay_replace({ transaction_id }),
      abort: (transaction_id) => link.client.abort_lighting_overlay_replace({ transaction_id }),
    },
    state.revision,
    cells,
    caps.overlay_chunk_capacity,
  );
}

export async function readSceneStatus(link: LightingLink): Promise<LightingSceneStatus> {
  await link.requireLightingFeature(LAYER_SCENES, "on-device layer scenes");
  return link.client.get_lighting_scene_status();
}

export async function readSceneStyleStatus(link: LightingLink): Promise<LightingSceneStyleStatus> {
  await link.requireLightingFeature(LAYER_SCENES, "on-device layer scenes");
  return link.client.get_lighting_scene_style_status();
}

export function readAllScenes(link: LightingLink): Promise<LightingSceneCell[]> {
  return readPinnedTable("scene", {
    status: async () => {
      const status = await readSceneStatus(link);
      return { revision: status.revision, total: status.scene_len };
    },
    page: (request) => link.client.get_lighting_scenes(request),
  });
}

export async function readCompiledSceneStatus(link: LightingLink): Promise<LightingCompiledSceneStatus> {
  await link.requireLightingFeature(COMPILED_LAYER_SCENES, "compiled layer-scene readback");
  return link.client.get_lighting_compiled_scene_status();
}

export function readAllCompiledScenes(link: LightingLink): Promise<LightingSceneCell[]> {
  // The immutable table is topology-pinned. A firmware/topology change in
  // the middle of paging restarts from a fresh status snapshot.
  return retryOnDrift("compiled scene topology", async () => {
    const status = await readCompiledSceneStatus(link);
    return readPages(
      (request) => link.client.get_lighting_compiled_scenes(request),
      status.topology_revision,
      status.scene_len,
    );
  });
}

export async function readConditionalSceneStatus(link: LightingLink): Promise<LightingConditionalSceneStatus> {
  await link.requireLightingFeature(COMPILED_CONDITIONAL_SCENES, "conditional-scene readback");
  return link.client.get_lighting_conditional_scene_status();
}

export function readAllConditionalScenes(link: LightingLink): Promise<LightingConditionalSceneCell[]> {
  return retryOnDrift("conditional scene topology", async () => {
    const status = await readConditionalSceneStatus(link);
    return readPages(
      (request) => link.client.get_lighting_conditional_scenes(request),
      status.topology_revision,
      status.cell_len,
    );
  });
}

export async function readOutputMode(link: LightingLink): Promise<LightingOutputModeState> {
  await link.requireLightingFeature(OUTPUT_MODE, "lighting output-mode readback");
  return link.client.get_lighting_output_mode();
}

export async function setLightingWakeLayers(link: LightingLink, layers: number): Promise<LightingOutputModeState> {
  await link.requireLightingFeature(OUTPUT_MODE, "lighting output-mode readback");
  return withRevisionRetry(
    () => link.client.get_lighting_state(),
    (expected_revision) => link.client.set_lighting_wake_layers({ expected_revision, layers }),
  );
}

export async function readExtension(link: LightingLink): Promise<LightingExtension> {
  await link.requireLightingFeature(EXTENSION_EFFECTS, "extension effects");
  return link.client.get_lighting_extension();
}

export async function readExtensionNames(link: LightingLink, kind: LightingExtensionNameKind): Promise<string[]> {
  const extension = await readExtension(link);
  return readLightingExtensionNames(link.client, kind, extension);
}

export async function readExtensionParams(link: LightingLink, effect: number): Promise<LightingExtensionParam[]> {
  // Feature-gate the effect pack itself; firmware that has the pack but
  // predates per-effect parameters rejects the request below, which callers
  // treat as "no parameter surface" rather than an error to surface.
  await link.requireLightingFeature(EXTENSION_EFFECTS, "extension effects");
  return readLightingExtensionParams(link.client, effect);
}

export function readRuntimeConditionalStatus(link: LightingLink): Promise<LightingRuntimeConditionalSceneStatus> {
  return readLightingRuntimeConditionalStatus({
    get_lighting_capabilities: () => link.lightingCapabilities(),
    get_lighting_runtime_conditional_scene_status: () =>
      link.client.get_lighting_runtime_conditional_scene_status(),
    get_lighting_extended_runtime_conditional_scene_status: () =>
      link.client.get_lighting_extended_runtime_conditional_scene_status(),
    get_lighting_advanced_runtime_conditional_scene_status: () =>
      link.client.get_lighting_advanced_runtime_conditional_scene_status(),
    get_lighting_rule_status: () => link.client.get_lighting_rule_status(),
  });
}

export async function readAllRuntimeConditionalScenes(link: LightingLink): Promise<RuntimeLightingRule[]> {
  await readRuntimeConditionalStatus(link);
  if (await link.hasLightingFeature(RULES)) {
    return readLightingRules(link.client);
  }
  if (await link.hasLightingFeature(RUNTIME_LAYER_INDICATOR_CONDITIONS)) {
    return (await readLightingAdvancedRuntimeConditionalScenes(link.client)).map(ruleFromAdvanced);
  }
  if (await link.hasLightingFeature(RUNTIME_EFFECTS_CONDITIONS)) {
    const cells = await readLightingExtendedRuntimeConditionalScenes(link.client);
    return cells.map(ruleFromExtended);
  }
  // Legacy firmware stores none of the extended predicates, so widening its cells loses nothing.
  const cells = await readLightingRuntimeConditionalScenes(link.client);
  return cells.map(ruleFromLegacy);
}

export async function replaceRuntimeConditionalCells(link: LightingLink, cells: RuntimeLightingRule[]): Promise<LightingState> {
  const status = await readRuntimeConditionalStatus(link);
  const client = link.client;
  if (await link.hasLightingFeature(RULES)) {
    const ruleStatus = await client.get_lighting_rule_status();
    const wireRules = cells.map(ruleToWire);
    for (let index = 0; index < wireRules.length; index += 1) {
      if (wireRules[index].predicates.length > ruleStatus.max_predicates) {
        throw new Error(
          `rule ${index + 1} has ${wireRules[index].predicates.length} predicates; ` +
            `firmware limit is ${ruleStatus.max_predicates}`,
        );
      }
      const unsupportedTag = wireRules[index].predicates.find(
        (predicate: LightingPredicate) => (ruleStatus.predicates & 2 ** predicate.tag) === 0,
      );
      if (unsupportedTag !== undefined) {
        throw new Error(
          `rule ${index + 1} uses predicate tag ${unsupportedTag.tag}, which this firmware cannot store`,
        );
      }
    }
    const chunks = encodeRuleChunks(cells, ruleStatus.page_bytes);
    const transaction = await client.begin_lighting_rule_replace({
      expected_revision: ruleStatus.revision,
      cell_count: cells.length,
    });
    try {
      for (const chunk of chunks) {
        await client.put_lighting_rule_chunk({
          transaction_id: transaction.id,
          ...chunk,
        });
      }
      return await client.commit_lighting_rule_replace({ transaction_id: transaction.id });
    } catch (error) {
      await client.abort_lighting_rule_replace({ transaction_id: transaction.id }).catch(() => undefined);
      throw error;
    }
  }
  const newPredicate = cells.findIndex(
    (cell) => cell.maintenance !== undefined || cell.split_transport !== undefined || (cell.unknown_predicates?.length ?? 0) > 0,
  );
  if (newPredicate !== -1) {
    throw new Error(
      `rule ${newPredicate + 1} requires the self-describing lighting rule API; update firmware first`,
    );
  }
  if (await link.hasLightingFeature(RUNTIME_LAYER_INDICATOR_CONDITIONS)) {
    return replaceInChunks(
      {
        begin: (expected_revision, cell_count) =>
          client.begin_lighting_advanced_runtime_conditional_scene_replace({
            expected_revision,
            cell_count,
          }),
        put: (transaction_id, offset, chunk) =>
          client.put_lighting_advanced_runtime_conditional_scene_chunk({
            transaction_id,
            offset,
            cells: chunk,
          }),
        commit: (transaction_id) =>
          client.commit_lighting_advanced_runtime_conditional_scene_replace({ transaction_id }),
        abort: (transaction_id) =>
          client.abort_lighting_advanced_runtime_conditional_scene_replace({ transaction_id }),
      },
      status.revision,
      cells,
      status.chunk_capacity,
    );
  }
  if (cells.some((cell) => cell.layers !== undefined || cell.indicators !== undefined)) {
    throw new Error("This firmware cannot store layer-set or lock-indicator conditions; update firmware first");
  }
  if (await link.hasLightingFeature(RUNTIME_EFFECTS_CONDITIONS)) {
    return replaceInChunks(
      {
        begin: (expected_revision, cell_count) => client.begin_lighting_extended_runtime_conditional_scene_replace({ expected_revision, cell_count }),
        put: (transaction_id, offset, chunk) => client.put_lighting_extended_runtime_conditional_scene_chunk({ transaction_id, offset, cells: chunk }),
        commit: (transaction_id) => client.commit_lighting_extended_runtime_conditional_scene_replace({ transaction_id }),
        abort: (transaction_id) => client.abort_lighting_extended_runtime_conditional_scene_replace({ transaction_id }),
      }, status.revision, cells.map(({ cell, connection, effects }) => ({ cell, connection, effects })), status.chunk_capacity,
    );
  }
  // Refuse rather than write a table the firmware would store without its
  // predicates. Dropping them silently is the exact failure this path
  // exists to prevent, and the rule would then match unconditionally.
  const gated = cells.findIndex(
    (cell) => cell.connection !== undefined || cell.effects !== undefined,
  );
  if (gated !== -1) {
    throw new Error(
      `rule ${gated + 1} names a connection or effects condition, which this ` +
        `firmware cannot store; update the firmware or remove the condition`,
    );
  }
  return replaceInChunks(
    {
      begin: (expected_revision, cell_count) =>
        client.begin_lighting_runtime_conditional_scene_replace({
          expected_revision,
          cell_count,
        }),
      put: (transaction_id, offset, chunk) =>
        client.put_lighting_runtime_conditional_scene_chunk({
          transaction_id,
          offset,
          cells: chunk,
        }),
      commit: (transaction_id) =>
        client.commit_lighting_runtime_conditional_scene_replace({ transaction_id }),
      abort: (transaction_id) =>
        client.abort_lighting_runtime_conditional_scene_replace({ transaction_id }),
    },
    status.revision,
    cells.map((entry) => entry.cell),
    status.chunk_capacity,
  );
}

export async function replaceSceneCells(link: LightingLink, cells: LightingSceneCell[], onProgress?: CellProgress): Promise<LightingState> {
  const status = await readSceneStatus(link);
  return replaceInChunks(
    {
      begin: (expected_revision, cell_count) =>
        link.client.begin_lighting_scene_replace({ expected_revision, cell_count }),
      put: (transaction_id, offset, chunk) =>
        link.client.put_lighting_scene_chunk({ transaction_id, offset, cells: chunk }),
      commit: (transaction_id) => link.client.commit_lighting_scene_replace({ transaction_id }),
      abort: (transaction_id) => link.client.abort_lighting_scene_replace({ transaction_id }),
    },
    status.revision,
    cells,
    status.chunk_capacity,
    onProgress,
  );
}

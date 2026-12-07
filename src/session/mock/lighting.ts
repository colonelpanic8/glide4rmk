// The simulated board's lighting: its state, the try-out overlay with its
// expiring cells, the extension effects and their parameters, the layer-scene
// table and the ordered rule table, each checked as the firmware checks it.
// MockSession offers its ops as the session's lighting (or "unsupported"
// everywhere, on a board built without lighting).

import type {
  LightingConditionalSceneStatus,
  LightingExtension,
  LightingExtensionLayers,
  LightingExtensionParam,
  LightingExtensionState,
  LightingBackgroundState,
  LightingLayerPolicy,
  LightingLedId,
  LightingOverlayCell,
  LightingOutputModeState,
  LightingRuntimeConditionalSceneStatus,
  LightingSceneCell,
  LightingSceneStatus,
  LightingState,
  TopicEvent,
} from "../../vendor/rynk-wasm/rynk_wasm";
import type { LightingOps, RuntimeLightingRule } from "../types";

import { unsupported } from "../unsupported";
import { mockProgramOps } from "./program";
import {
  SCENE_CHUNK_CAPACITY,
  compiledSceneStatus,
  effectParamSpecs,
  requireCompiledScenes,
  requireConditionalScenes,
  requireExtensionEffects,
  requireRuntimeConditional,
  requireScenes,
  checkConditionalCell,
  checkExtendedConditionalCell,
  checkExtensionState,
  checkSceneCell,
  lightingCapabilities,
} from "./lighting-checks";
import { latency } from "./latency";
import type { BoardSpec } from "./spec";

/** One text for one light, whatever order its fields were written in, as the firmware compares them. */
const sameLight = (effect: unknown): string =>
  JSON.stringify(effect, (_, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value,
  );

// Conditional cells are much wider on the wire than scene cells, so the
// firmware pages them far more coarsely (LIGHTING_CONDITIONAL_SCENE_CHUNK_SIZE).
const CONDITIONAL_CHUNK_CAPACITY = 8;

const sceneKey = (cell: { layer: number; led_id: LightingLedId }): string =>
  `${cell.layer}:${cell.led_id}`;

const cloneScene = (cell: LightingSceneCell): LightingSceneCell => structuredClone(cell);

interface OverlayEntry {
  cell: LightingOverlayCell;
  /** Clock timestamp at which the cell expires; null = no TTL. */
  expiresAt: number | null;
}

/** What the lighting needs of the session it belongs to. */
export interface LightingHost {
  emit(event: TopicEvent): void;
  /** The layers active now (a wake layer wakes the lights). */
  activeLayers(): Iterable<number>;
  closed(): boolean;
}

export class MockLighting {
  readonly knownLeds: Set<LightingLedId>;
  private revision = 1;
  private outputEnabled = true;
  private outputModeState: LightingOutputModeState | null = null;
  private brightness = 0;
  private background!: LightingBackgroundState;
  private overlay = new Map<LightingLedId, OverlayEntry>();
  private extensionState: LightingExtensionState | null = null;
  private extensionOverlay: number | undefined;
  /** Live parameter values keyed `${effect}:${index}`, seeded from defaults. */
  private readonly extensionParamValues = new Map<string, number>();
  /** Durable scene table keyed `${layer}:${led_id}`, insertion-ordered. */
  private readonly sceneTable = new Map<string, LightingSceneCell>();
  /** Mutable conditional table. A list, not a map: rules compose in table
   *  order, later rules win shared slots, and duplicates are legitimate. */
  private runtimeConditional: RuntimeLightingRule[] = [];
  private layerPolicy: LightingLayerPolicy = "EffectiveOnly";
  private ttlTimer: ReturnType<typeof setTimeout> | null = null;

  readonly spec: BoardSpec;
  private readonly host: LightingHost;

  constructor(spec: BoardSpec, host: LightingHost) {
    this.spec = spec;
    this.host = host;
    this.knownLeds = new Set(spec.topology.leds.map((led) => led.id));
    for (const cell of spec.seedScenes ?? []) checkSceneCell(this, cell);
    for (const cell of spec.compiledScenes ?? []) checkSceneCell(this, cell);
    for (const cell of spec.conditionalScenes ?? []) checkConditionalCell(this, cell);
    (spec.seedRuntimeConditionalScenes ?? []).forEach((cell, index) => checkExtendedConditionalCell(this, cell, index));
    this.reset();
  }

  /** Back to what the firmware boots with (a storage reset). */
  reset(): void {
    this.revision = 1;
    this.outputEnabled = true;
    this.outputModeState = this.spec.lightingOutputMode ? structuredClone(this.spec.lightingOutputMode) : null;
    this.brightness = this.spec.brightness;
    this.background = { ...this.spec.background };
    this.overlay.clear();
    this.extensionState = this.spec.extensionEffects ? { ...this.spec.extensionEffects.initial } : null;
    this.extensionOverlay = this.spec.extensionEffects?.overlay ?? undefined;
    this.extensionParamValues.clear();
    for (const [effect, params] of Object.entries(this.spec.extensionEffects?.params ?? {})) {
      params.forEach((param, index) => this.extensionParamValues.set(`${effect}:${index}`, param.default));
    }
    this.sceneTable.clear();
    for (const cell of this.spec.seedScenes ?? []) this.sceneTable.set(sceneKey(cell), cloneScene(cell));
    this.runtimeConditional = structuredClone(this.spec.seedRuntimeConditionalScenes ?? []);
    this.layerPolicy = this.spec.initialLayerPolicy ?? "EffectiveOnly";
  }

  close(): void {
    if (this.ttlTimer !== null) clearTimeout(this.ttlTimer);
    this.ttlTimer = null;
  }

  readonly ops: LightingOps = {
    capabilities: () => latency(() => lightingCapabilities(this)),
    state: () => latency(() => this.lightingState()),
    otherHalf: () => latency(() => this.spec.otherHalf ?? null),
    outputMode: () =>
      latency(() => {
        if (this.outputModeState === null) {
          throw unsupported("lighting output-mode readback");
        }
        return structuredClone(this.outputModeState);
      }),
    setWakeLayers: (layers) =>
      latency(() => {
        if (this.outputModeState === null) {
          throw unsupported("lighting wake-layer configuration");
        }
        const maxMask = 2 ** this.spec.capabilities.num_layers;
        if (!Number.isSafeInteger(layers) || layers < 0 || layers >= maxMask) {
          throw new Error(`wake-layer mask ${layers} is outside this keyboard's layers`);
        }
        const wakeActive = [...this.host.activeLayers()].some(
          (layer) => Math.floor(layers / 2 ** layer) % 2 === 1,
        );
        this.outputModeState = {
          ...this.outputModeState,
          wake_layers: layers,
          wake_active: wakeActive,
          effective_enabled:
            wakeActive ||
            this.outputModeState.mode === "AlwaysOn" ||
            (this.outputModeState.mode === "PoweredOnly" && this.outputModeState.powered),
        };
        this.touchLighting();
        return structuredClone(this.outputModeState);
      }),
    topology: () => latency(() => this.spec.topology),
    replaceOverlay: (cells) =>
      latency(() => {
        const now = Date.now();
        const next = new Map<LightingLedId, OverlayEntry>();
        for (const cell of cells) {
          if (!this.knownLeds.has(cell.led_id)) throw new Error(`unknown LED ${cell.led_id}`);
          if (cell.ttl_ms !== undefined && cell.ttl_ms <= 0) throw new Error("invalid TTL");
          next.set(cell.led_id, {
            cell,
            expiresAt: cell.ttl_ms === undefined ? null : now + cell.ttl_ms,
          });
        }
        this.overlay = next;
        return this.touchLighting();
      }),
    clearOverlay: () =>
      latency(() => {
        this.overlay.clear();
        return this.touchLighting();
      }),
    readOverlay: () =>
      latency(() => {
        this.pruneExpired();
        const now = Date.now();
        return [...this.overlay.values()].map(({ cell, expiresAt }) => ({
          ...cell,
          ttl_ms: expiresAt === null ? undefined : Math.max(1, expiresAt - now),
        }));
      }),
    setState: (state) =>
      latency(() => {
        this.outputEnabled = state.output_enabled;
        this.brightness = state.output_brightness;
        this.background = { ...state.background };
        return this.touchLighting();
      }),
    extension: () => latency(() => this.readExtension()),
    extensionLayers: () => latency(() => this.readExtensionLayers()),
    extensionNames: (kind) =>
      latency(() => {
        const pack = requireExtensionEffects(this.spec);
        return [...(kind === "Effects" ? pack.effects : pack.palettes)];
      }),
    setExtensionState: (state) => this.setExtensionSelection(state),
    setExtensionLayers: (overlay) => this.setExtensionLayerSelection(overlay),
    extensionParams: (effect) => latency(() => this.readExtensionParams(effect)),
    setExtensionParam: (effect, index, value) => this.setExtensionParamValue(effect, index, value),
    ...mockProgramOps(() => this.spec.extensionEffects?.programs === true),
    scenes: {
      sceneStatus: () => latency(() => this.sceneStatus()),
      readScenes: () =>
        latency(() => {
          requireScenes(this.spec);
          return [...this.sceneTable.values()].map(cloneScene);
        }),
      replaceScenes: (cells, onProgress) =>
        latency(() => {
          requireScenes(this.spec);
          const capacity = this.spec.sceneCapacity!;
          if (cells.length > capacity) {
            throw new Error(`scene table full: ${cells.length} cells, capacity ${capacity}`);
          }
          // The chunks the real transaction would send, all at once here.
          for (let left = cells.length; left > 0; left = Math.max(0, left - SCENE_CHUNK_CAPACITY)) onProgress?.(left);
          onProgress?.(0);
          // Validate the whole batch before mutating, like the transactional
          // commit on real firmware: a bad cell leaves the table untouched.
          const next = new Map<string, LightingSceneCell>();
          for (const cell of cells) {
            checkSceneCell(this, cell);
            // The firmware refuses a replace that names a key twice on a layer
            // (rmk lighting/standard/engine.rs, put_scene_chunk).
            if (next.has(sceneKey(cell))) throw new Error(`scene cell for layer ${cell.layer}, LED ${cell.led_id} given twice`);
            next.set(sceneKey(cell), cloneScene(cell));
          }
          // The firmware holds each different light once, in a pool of its own
          // size, and refuses a table that needs more (rmk
          // lighting/standard/scenes.rs, SceneTable::set, SCENE_STYLE_CAP).
          const effects = new Set([...next.values()].map((cell) => sameLight(cell.effect))).size;
          const effectCapacity = this.spec.sceneEffectCapacity;
          if (effectCapacity !== undefined && effects > effectCapacity) {
            throw new Error(`scene table full: ${effects} different lights, capacity ${effectCapacity}`);
          }
          this.sceneTable.clear();
          for (const [key, cell] of next) this.sceneTable.set(key, cell);
          return this.touchLighting();
        }),
      setLayerPolicy: (policy) =>
        latency(() => {
          requireScenes(this.spec);
          this.layerPolicy = policy;
          return this.touchLighting();
        }),
      compiledStatus: () => latency(() => compiledSceneStatus(this.spec)),
      readCompiledScenes: () =>
        latency(() => {
          requireCompiledScenes(this.spec);
          return this.spec.compiledScenes!.map(cloneScene);
        }),
      conditionalStatus: () => latency(() => this.conditionalSceneStatus()),
      readConditionalScenes: () =>
        latency(() => {
          requireConditionalScenes(this.spec);
          return structuredClone(this.spec.conditionalScenes ?? []);
        }),
    },
    conditionalScenes: {
      status: () => latency(() => this.runtimeConditionalStatus()),
      read: () =>
        latency(() => {
          requireRuntimeConditional(this.spec);
          return structuredClone(this.runtimeConditional);
        }),
      replace: (cells) =>
        latency(() => {
          requireRuntimeConditional(this.spec);
          const capacity = this.spec.runtimeConditionalCapacity!;
          if (cells.length > capacity) {
            throw new Error(
              `ConditionalSceneFull: ${cells.length} cells, capacity ${capacity}`,
            );
          }
          // Validate the whole batch before mutating, like the transactional
          // commit on real firmware: a bad cell leaves the table untouched.
          const next = cells.map((cell, index) => {
            checkExtendedConditionalCell(this, cell, index);
            return structuredClone(cell);
          });
          // Order is the meaning — the batch is stored exactly as given.
          this.runtimeConditional = next;
          return this.touchLighting();
        }),
    },
  };

  /** The lighting state as the keyboard reports it. */
  lightingState(): LightingState {
    return {
      revision: this.revision,
      output_enabled: this.outputEnabled,
      output_brightness: this.brightness,
      background: { ...this.background },
      overlay_len: this.overlay.size,
    };
  }

  private readExtension(): LightingExtension {
    const pack = requireExtensionEffects(this.spec);
    return {
      revision: this.revision,
      effect_count: pack.effects.length,
      palette_count: pack.palettes.length,
      state: { ...this.extensionState! },
    };
  }

  private readExtensionLayers(): LightingExtensionLayers {
    const pack = requireExtensionEffects(this.spec);
    if (pack.overlay === undefined) {
      throw unsupported("extension effect layering");
    }
    return { revision: this.revision, overlay: this.extensionOverlay };
  }

  private readExtensionParams(effect: number): LightingExtensionParam[] {
    return effectParamSpecs(this.spec, effect).map((spec, index) => ({
      name: spec.name,
      min: spec.min,
      max: spec.max,
      default: spec.default,
      value: this.extensionParamValues.get(`${effect}:${index}`) ?? spec.default,
    }));
  }

  /** Match the live backend: discover the current revision, perform a guarded
   *  write, and retry that handshake once if another lighting mutation wins the
   *  race. `prepare` validates the request and returns the mutation to commit,
   *  so an invalid request is rejected on its own terms rather than as a
   *  conflict. */
  private async guardedLightingWrite(
    what: string,
    prepare: () => () => void,
  ): Promise<LightingState> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const current = await latency(() => this.revision);
      try {
        return await latency(() => {
          const commit = prepare();
          if (this.revision !== current) {
            throw new Error(
              `StateRevisionConflict: lighting revision moved ` +
                `(expected ${current}, now ${this.revision})`,
            );
          }
          commit();
          return this.touchLighting();
        });
      } catch (error) {
        if (attempt !== 0 || !String(error).includes("RevisionConflict")) throw error;
      }
    }
    throw new Error(`${what} revision retry exhausted`);
  }

  private setExtensionParamValue(
    effect: number,
    index: number,
    value: number,
  ): Promise<LightingState> {
    return this.guardedLightingWrite("extension parameter", () => {
      const spec = effectParamSpecs(this.spec, effect)[index];
      if (spec === undefined) {
        throw new Error(`extension effect ${effect} has no parameter ${index}`);
      }
      if (!Number.isInteger(value) || value < spec.min || value > spec.max) {
        throw new Error(
          `extension parameter ${spec.name} ${value} is outside ${spec.min}..=${spec.max}`,
        );
      }
      return () => this.extensionParamValues.set(`${effect}:${index}`, value);
    });
  }

  private setExtensionSelection(state: LightingExtensionState): Promise<LightingState> {
    return this.guardedLightingWrite("extension", () => {
      checkExtensionState(requireExtensionEffects(this.spec), state);
      return () => {
        this.extensionState = { ...state };
      };
    });
  }

  private setExtensionLayerSelection(overlay: number | undefined): Promise<LightingState> {
    return this.guardedLightingWrite("extension layering", () => {
      this.readExtensionLayers(); // rejects when this firmware cannot layer
      const pack = requireExtensionEffects(this.spec);
      if (
        overlay !== undefined &&
        (!Number.isInteger(overlay) || overlay < 0 || overlay >= pack.effects.length)
      ) {
        throw new Error(`extension overlay effect ${overlay} out of range`);
      }
      return () => {
        this.extensionOverlay = overlay;
      };
    });
  }

  private sceneStatus(): LightingSceneStatus {
    requireScenes(this.spec);
    return {
      revision: this.revision,
      capacity: this.spec.sceneCapacity!,
      scene_len: this.sceneTable.size,
      policy: this.layerPolicy,
      chunk_capacity: SCENE_CHUNK_CAPACITY,
    };
  }

  private conditionalSceneStatus(): LightingConditionalSceneStatus {
    requireConditionalScenes(this.spec);
    const controls = structuredClone(
      this.spec.lightingControls ?? {
        output_toggle_user_action: undefined,
        wake_layers: 0,
      },
    );
    if (this.outputModeState !== null) controls.wake_layers = this.outputModeState.wake_layers;
    return {
      topology_revision: this.spec.topology.revision,
      cell_len: this.spec.conditionalScenes?.length ?? 0,
      chunk_capacity: SCENE_CHUNK_CAPACITY,
      controls,
    };
  }

  private runtimeConditionalStatus(): LightingRuntimeConditionalSceneStatus {
    requireRuntimeConditional(this.spec);
    return {
      // Unlike the compiled table, this one participates in the lighting
      // state revision — it is mutable.
      revision: this.revision,
      capacity: this.spec.runtimeConditionalCapacity!,
      cell_len: this.runtimeConditional.length,
      chunk_capacity: CONDITIONAL_CHUNK_CAPACITY,
    };
  }

  /** After any overlay mutation: bump revision, rearm TTL expiry, notify. */
  private touchLighting(): LightingState {
    this.revision += 1;
    this.scheduleExpiry();
    this.host.emit({ LightingChange: undefined });
    return this.lightingState();
  }

  private pruneExpired(): boolean {
    const now = Date.now();
    let pruned = false;
    for (const [id, entry] of this.overlay) {
      if (entry.expiresAt !== null && entry.expiresAt <= now) {
        this.overlay.delete(id);
        pruned = true;
      }
    }
    return pruned;
  }

  private scheduleExpiry(): void {
    if (this.ttlTimer !== null) {
      clearTimeout(this.ttlTimer);
      this.ttlTimer = null;
    }
    if (this.host.closed()) return;
    let next = Infinity;
    for (const { expiresAt } of this.overlay.values()) {
      if (expiresAt !== null) next = Math.min(next, expiresAt);
    }
    if (next === Infinity) return;
    this.ttlTimer = setTimeout(() => {
      this.ttlTimer = null;
      if (this.pruneExpired()) {
        this.revision += 1;
        this.host.emit({ LightingChange: undefined });
      }
      this.scheduleExpiry();
    }, Math.max(0, next - Date.now()));
  }
}

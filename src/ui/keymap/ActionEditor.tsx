// The binding editor shown in the inspector for a selected key or encoder
// direction. Category tabs → pick → commit(action).

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Action, KeyAction, ModifierCombination } from "../../model/action-types";
import { anyModifier } from "../labels";
import { modifierText } from "../keyface/modifiers";
import { useOs } from "../preferences";
import { ModGrid } from "./ModGrid";
import { noModifiers } from "../../model/slots";
import { decodeMacros, macroPreview } from "../../model/macros";
import { DEFAULT_TAP_HOLD_PROFILE, morsePatternGlyph } from "../../model/morse";
import { useWorkbench } from "../state";
import { morseProfileSummary } from "../morse-profile";
import { Button, SectionLabel, Segmented, cx } from "../kit";
import { PickKey } from "./PickKey";
import { isTapPattern } from "./pickKey";
import { LIGHT_ACTIONS, SYSTEM_ACTIONS } from "./action-catalog";
import { useKeyText } from "../useKeyText";
import { LAYER_ACTION_KINDS, layerAction, type LayerActionKind } from "./layer-kinds";
import { layerChoice } from "./pickCurrent";
import { PICKED_TILE } from "./pickTiles";
import { termFor, useTerms, useWording, type TermId } from "../terms";

type Tab =
  | "keys"
  | "mods"
  | "layers"
  | "behavior"
  | "advanced"
  | "macros"
  | "morse"
  | "system"
  | "lighting";


function Keycap({
  children,
  onClick,
  title,
  active,
  wide,
}: {
  children: ReactNode;
  onClick: () => void;
  title?: string;
  active?: boolean;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cx(
        "flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-md border px-1.5 font-mono text-body",
        "transition-all duration-120 active:translate-y-px",
        wide && "px-2.5",
        active ? PICKED_TILE : "border-line bg-raised text-ink hover:border-line-strong hover:bg-hover",
      )}
    >
      {children}
    </button>
  );
}

function LayerPicker({
  numLayers,
  onPick,
  current = null,
}: {
  numLayers: number;
  onPick: (action: Action) => void;
  /** The layer switch being edited: it opens on its way, with its layer bordered. */
  current?: { kind: LayerActionKind; layer: number } | null;
}) {
  const [kind, setKind] = useState<LayerActionKind>(current?.kind ?? "LayerOn");
  const term = useTerms();
  const hint = term(LAYER_ACTION_KINDS.find((k) => k.id === kind)!.hint);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {LAYER_ACTION_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setKind(k.id)}
            className={cx(
              "cursor-pointer rounded-full border px-2.5 py-1 text-small font-medium transition-colors duration-120",
              kind === k.id
                ? "border-accent bg-accent-dim/40 text-accent"
                : "border-line text-mute hover:border-line-strong hover:text-ink",
            )}
          >
            {term(k.label)}
          </button>
        ))}
      </div>
      <div className="text-small text-faint">{hint}</div>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: numLayers }, (_, n) => (
          <Keycap key={n} wide active={current?.kind === kind && current.layer === n} onClick={() => onPick(layerAction(kind, n))}>
            L{n}
          </Keycap>
        ))}
      </div>
    </div>
  );
}

/** Mini action picker for tap-hold slots — also reused by the advanced
 *  editors (morse pattern actions) that commit a bare `Action`. It opens on
 *  `current`: its tab, with its tile, modifiers or layer marked (give it a
 *  `key` per thing edited, so another one opens on its own). */
export function SlotPicker({
  numLayers,
  onPick,
  current = null,
  fill = false,
}: {
  numLayers: number;
  onPick: (action: Action) => void;
  /** The action being edited. */
  current?: Action | null;
  /** As tall as its place (a behavior editor's pane), rather than capped. */
  fill?: boolean;
}) {
  const held = current !== null && typeof current === "object" && "Modifier" in current ? current.Modifier : null;
  const layer = layerChoice(current, "tap");
  const [tab, setTab] = useState<"keys" | "mods" | "layers">(held ? "mods" : layer ? "layers" : "keys");
  const [mods, setMods] = useState<ModifierCombination>(held ?? noModifiers());
  const os = useOs();
  return (
    <div className={cx("flex flex-col gap-2.5 rounded-lg border border-line-soft bg-well/60 p-2.5", fill && "min-h-0 flex-1")}>
      <div className="flex gap-1">
        {(["keys", "mods", "layers"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cx(
              "cursor-pointer rounded-md px-2 py-1 text-small font-medium capitalize transition-colors duration-120",
              tab === t ? "bg-raised text-ink" : "text-faint hover:text-mute",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "keys" && (
        <PickKey
          compact
          fill={fill}
          scope="slot"
          current={current}
          follow=""
          onPick={(pick) => {
            // A slot's picker offers actions only (pickKey.ts narrowTo).
            if (pick !== "Transparent" && !isTapPattern(pick)) onPick(pick);
          }}
        />
      )}
      {tab === "mods" && (
        <div className="flex flex-col gap-2.5">
          <ModGrid mods={mods} onChange={setMods} />
          <Button
            variant="primary"
            disabled={!anyModifier(mods)}
            onClick={() => onPick({ Modifier: mods })}
          >
            Use {modifierText(mods, os) || "modifier"}
          </Button>
        </div>
      )}
      {tab === "layers" && (
        <LayerPicker numLayers={numLayers} onPick={onPick} current={layer && layer.kind !== "HoldTap" ? { kind: layer.kind, layer: layer.layer } : null} />
      )}
    </div>
  );
}

function TapHoldEditor({
  current,
  numLayers,
  onCommit,
}: {
  current: KeyAction;
  numLayers: number;
  onCommit: (action: KeyAction) => void;
}) {
  const keyText = useKeyText();
  const initial =
    typeof current === "object" && "TapHold" in current ? current.TapHold : null;
  const { state } = useWorkbench();
  const [tap, setTap] = useState<Action>(initial?.[0] ?? "No");
  const [hold, setHold] = useState<Action>(initial?.[1] ?? "No");
  const [profile, setProfile] = useState<number>(initial?.[2] ?? DEFAULT_TAP_HOLD_PROFILE);
  const [slot, setSlot] = useState<"tap" | "hold">("tap");

  const slotButton = (which: "tap" | "hold", value: Action) => (
    <button
      type="button"
      onClick={() => setSlot(which)}
      className={cx(
        "flex flex-1 cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2 transition-colors duration-120",
        slot === which
          ? "border-accent bg-accent-dim/30"
          : "border-line bg-raised hover:border-line-strong",
      )}
    >
      <span className="text-caption font-semibold uppercase tracking-wider text-faint">
        {which}
      </span>
      <span className={cx("font-mono text-ui", value === "No" ? "text-faint" : "text-ink")}>
        {keyText.label(value) || "unset"}
      </span>
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="text-small text-faint">
        One action on tap, another on hold. Pick a slot, then choose its action.
      </div>
      <div className="flex gap-2">
        {slotButton("tap", tap)}
        {slotButton("hold", hold)}
      </div>
      <SlotPicker
        numLayers={numLayers}
        onPick={(a) => (slot === "tap" ? setTap(a) : setHold(a))}
      />
      <label className="flex items-center justify-between gap-3 text-body text-mute">
        Timing profile
        <select
          value={profile}
          onChange={(event) => setProfile(Number(event.target.value))}
          className="max-w-72 rounded-md border border-line bg-raised px-2 py-1.5 text-body text-ink"
        >
          <option value={DEFAULT_TAP_HOLD_PROFILE}>Board default</option>
          {profile !== DEFAULT_TAP_HOLD_PROFILE &&
            !state.morseProfiles.some((entry) => entry.index === profile) && (
              <option value={profile}>Missing profile · slot {profile}</option>
            )}
          {state.morseProfiles.map((entry) => (
            <option key={entry.index} value={entry.index}>
              {entry.name} · {morseProfileSummary(entry.profile)}
            </option>
          ))}
        </select>
      </label>
      <div className="text-small leading-relaxed text-faint">
        Profiles are durable runtime configuration. Edit them under Advanced → Profiles;
        TOML export represents this binding inline as MT, LT, or TH with a shared profile.
      </div>
      <Button
        variant="primary"
        disabled={tap === "No" && hold === "No"}
        onClick={() => onCommit({ TapHold: [tap, hold, profile] })}
      >
        Bind tap-hold
      </Button>
    </div>
  );
}

function PickList<T extends string>({
  items,
  onPick,
}: {
  items: Array<{ id: T; label: string; hint: string; danger?: boolean }>;
  onPick: (id: T) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onPick(item.id)}
          className={cx(
            "cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors duration-120",
            item.danger
              ? "border-danger/35 bg-danger-dim/15 hover:border-danger/60"
              : "border-line bg-raised hover:border-line-strong",
          )}
        >
          <div
            className={cx("text-ui font-medium", item.danger ? "text-danger" : "text-ink")}
          >
            {item.label}
          </div>
          <div className="text-small text-faint">{item.hint}</div>
        </button>
      ))}
    </div>
  );
}

function MacroPickerTab({ onCommit }: { onCommit: (action: KeyAction) => void }) {
  const { state } = useWorkbench();
  const macros = useMemo(() => decodeMacros(state.macroOps), [state.macroOps]);
  if (macros.length === 0) {
    return (
      <div className="py-6 text-center text-body leading-relaxed text-faint">
        No macros defined yet.
        <br />
        Create them in Advanced → Macros.
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
      {macros.map((macro, n) => (
        <button
          key={n}
          type="button"
          onClick={() => onCommit({ Single: { TriggerMacro: n } })}
          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-raised px-3 py-2 text-left transition-colors duration-120 hover:border-line-strong"
        >
          <span className="rounded-md border border-cap-edge bg-cap px-1.5 py-0.5 font-mono text-small text-cap-ink">
            M{n}
          </span>
          <span className="min-w-0 flex-1 truncate text-body text-mute">
            {macroPreview(macro)}
          </span>
        </button>
      ))}
    </div>
  );
}

function MorsePickerTab({ onCommit }: { onCommit: (action: KeyAction) => void }) {
  const { state } = useWorkbench();
  const configured = state.morse
    .map((m, n) => ({ morse: m, n }))
    .filter(({ morse }) => morse.actions.length > 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-small leading-relaxed text-faint">
        Bind a morse (tap-dance) slot to this key. Edit patterns in Advanced → Morse.
      </div>
      {configured.length === 0 ? (
        <div className="py-4 text-center text-body text-faint">
          No morse slots configured yet.
        </div>
      ) : (
        <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto pr-1">
          {configured.map(({ morse, n }) => (
            <button
              key={n}
              type="button"
              onClick={() => onCommit({ Morse: n })}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-raised px-3 py-2 text-left transition-colors duration-120 hover:border-line-strong"
            >
              <span className="rounded-md border border-cap-edge bg-cap px-1.5 py-0.5 font-mono text-small text-cap-ink">
                Mo{n}
              </span>
              <span className="tnum text-body text-mute">
                {morse.actions.length} pattern{morse.actions.length === 1 ? "" : "s"}
              </span>
              <span className="min-w-0 flex-1 truncate text-right font-mono text-small text-faint">
                {morse.actions
                  .slice(0, 3)
                  .map(([p]) => morsePatternGlyph(p))
                  .join("  ")}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A lighting binding opens on the Lighting tab so its presets and status are in view. */
function initialTab(current: KeyAction): Tab {
  if (typeof current === "object" && "Single" in current) {
    const single = current.Single;
    if (typeof single === "object" && "Light" in single) return "lighting";
  }
  return "keys";
}

export function ActionEditor({
  current,
  numLayers,
  onCommit,
}: {
  current: KeyAction;
  numLayers: number;
  onCommit: (action: KeyAction) => void;
}) {
  const { bundle, state } = useWorkbench();
  const [tab, setTab] = useState<Tab>(() => initialTab(current));
  const [keyMods, setKeyMods] = useState<ModifierCombination>(noModifiers);
  const [oneShot, setOneShot] = useState(false);
  const os = useOs();

  const wording = useWording();
  const tabs = useMemo(() => {
    const term = (id: TermId) => termFor(id, wording);
    const out: Array<{ id: Tab; label: string }> = [
      { id: "keys", label: term("pick.keys") },
      { id: "mods", label: term("pick.mods") },
      { id: "layers", label: "Layers" },
      { id: "behavior", label: "Behavior" },
      { id: "advanced", label: term("behavior.tapHold") },
    ];
    if (bundle.caps.macro_space_size > 0) out.push({ id: "macros", label: term("section.macros") });
    if (bundle.caps.max_morses > 0) out.push({ id: "morse", label: term("section.morse") });
    out.push({ id: "system", label: "System" }, { id: "lighting", label: "Lighting" });
    return out;
  }, [bundle.caps.macro_space_size, bundle.caps.max_morses, wording]);

  const boardLightingActions = useMemo(() => {
    const actions: Array<{ action: number; label: string; hint: string }> = [];
    const toggle = state.lightingControls.output_toggle_user_action;
    if (toggle !== undefined) {
      actions.push({
        action: toggle,
        label: `Board output toggle · U${toggle}`,
        hint: "Bind the exact user action configured by this firmware",
      });
    }
    const cycle = state.lightingOutputMode?.cycle_user_action;
    if (cycle !== undefined && cycle !== toggle) {
      actions.push({
        action: cycle,
        label: `Board output policy · U${cycle}`,
        hint: "Bind this board's configured always-on/off/powered-only control",
      });
    }
    return actions;
  }, [state.lightingControls.output_toggle_user_action, state.lightingOutputMode?.cycle_user_action]);

  const systemActions = [
    ...(bundle.boardProfile?.userActions ?? []).map((item) => ({
      ...item,
      id: `user:${item.id}`,
      action: { Single: { User: item.id } } as KeyAction,
    })),
    ...SYSTEM_ACTIONS.map((item) => ({
      ...item,
      id: `system:${item.id}`,
      action: { Single: { KeyboardControl: item.id } } as KeyAction,
    })),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Segmented
        className="flex-wrap"
        size="sm"
        items={tabs.map((t) => ({ value: t.id, label: t.label }))}
        value={tab}
        onChange={setTab}
      />

      {tab === "keys" && (
        <PickKey
          onPick={(pick) => onCommit(pick === "Transparent" || isTapPattern(pick) ? pick : { Single: pick })}
        />
      )}

      {tab === "mods" && (
        <div className="flex flex-col gap-3">
          <div className="text-small text-faint">
            Bind a modifier combination to this key.
          </div>
          <ModGrid mods={keyMods} onChange={setKeyMods} />
          <label className="flex cursor-pointer items-center gap-2 text-body text-mute">
            <input
              type="checkbox"
              checked={oneShot}
              onChange={(e) => setOneShot(e.target.checked)}
              className="accent-(--color-accent)"
            />
            One-shot (applies to the next keypress)
          </label>
          <Button
            variant="primary"
            disabled={!anyModifier(keyMods)}
            onClick={() =>
              onCommit({
                Single: oneShot ? { OneShotModifier: keyMods } : { Modifier: keyMods },
              })
            }
          >
            Bind {modifierText(keyMods, os) || "modifier"}
          </Button>
        </div>
      )}

      {tab === "layers" && (
        <LayerPicker numLayers={numLayers} onPick={(a) => onCommit({ Single: a })} />
      )}

      {tab === "behavior" && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onCommit("Transparent")}
            className="cursor-pointer rounded-lg border border-line bg-raised px-3 py-2.5 text-left transition-colors duration-120 hover:border-line-strong"
          >
            <div className="text-ui font-medium text-ink">▽ Transparent</div>
            <div className="text-small text-faint">Falls through to the layer below</div>
          </button>
          <button
            type="button"
            onClick={() => onCommit("No")}
            className="cursor-pointer rounded-lg border border-line bg-raised px-3 py-2.5 text-left transition-colors duration-120 hover:border-line-strong"
          >
            <div className="text-ui font-medium text-ink">∅ No action</div>
            <div className="text-small text-faint">Key does nothing on this layer</div>
          </button>
        </div>
      )}

      {tab === "advanced" && (
        <TapHoldEditor current={current} numLayers={numLayers} onCommit={onCommit} />
      )}

      {tab === "macros" && <MacroPickerTab onCommit={onCommit} />}

      {tab === "morse" && <MorsePickerTab onCommit={onCommit} />}

      {tab === "system" && (
        <PickList
          items={systemActions}
          onPick={(id) => onCommit(systemActions.find((item) => item.id === id)!.action)}
        />
      )}

      {tab === "lighting" && (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {boardLightingActions.length > 0 && (
            <div>
              <SectionLabel>Board controls</SectionLabel>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {boardLightingActions.map((item) => (
                  <button
                    key={item.action}
                    type="button"
                    onClick={() => onCommit({ Single: { User: item.action } })}
                    className="cursor-pointer rounded-lg border border-accent-deep/40 bg-accent-dim/15 px-3 py-2 text-left transition-colors duration-120 hover:border-accent-deep"
                  >
                    <div className="text-ui font-medium text-accent">{item.label}</div>
                    <div className="text-small text-faint">{item.hint}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
          <SectionLabel>Protocol actions</SectionLabel>
          <PickList items={LIGHT_ACTIONS} onPick={(id) => onCommit({ Single: { Light: id } })} />
        </div>
      )}
    </div>
  );
}

// Pick Key, as in GLIDE: modifier chips (L/R, named as the computer names
// them) that go with the next key, a search that also finds layers and your
// behaviors (Enter picks the first result), quick links to the groups, and
// every key RMK has in its group (pickKey.ts). The same picker, compact, fills
// a behavior's slot, a macro step or a pointing key (`scope`). The value being
// edited (`current`) is bordered, and each time `follow` changes (another key,
// slot or step) the picker opens on it: All keys when it is there, scrolled to it.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { Action, HidKeyCode, ModifierCombination } from "../../model/action-types";
import { decodeMacros, macroPreview } from "../../model/macros";
import { labelAt } from "../../model/behavior-labels";
import { noModifiers } from "../../model/slots";

import { useWorkbench } from "../state";
import { useCapabilities } from "../use-capabilities";
import { layerName } from "../layer-names";
import { LOCALES, activeLocale, getLocaleId, subscribeLocale } from "../locale";
import { useOs } from "../preferences";
import { termFor, useWording } from "../terms";
import { MODIFIER_ORDER, chordText, type Modifier } from "../keyface/modifiers";
import { LIBRARY_KINDS, behaviorTitle } from "../behaviors/library";
import { cx } from "../kit";
import { SearchIcon } from "../icons";

import { anyModifier } from "../labels";
import { mergeModifiers } from "./actions";
import {
  allBehaviorTiles,
  behaviorEntries,
  behaviorTiles,
  layerTiles,
  listsGroup,
  narrowTo,
  offeredIn,
  pickKeyGroups,
  searchTiles,
  searchesGroup,
  type Pick,
  type PickOffer,
  type PickScope,
  type Tile,
  type TileGroup,
} from "./pickKey";
import { GroupTiles } from "./TileButtons";
import { chipsFor, keyWithModifiers, layerChoice, tileFor, withModifierToggled } from "./pickCurrent";
import { ModifierChips } from "./ModifierChips";
import { ListedBehaviors, ListedLayers } from "./PickListed";
import { layerMetadataOf, macroOpsOf, morseProfilesOf } from "../../model/wanted";

function armedModifiers(side: "left" | "right", armed: ReadonlySet<Modifier>): ModifierCombination {
  const mods = noModifiers();
  for (const id of armed) mods[`${side}_${id}`] = true;
  return mods;
}

/** A tile's action with the armed modifiers added; they go with keys only. */
function withArmed(action: Pick, mods: ModifierCombination): Pick {
  if (!anyModifier(mods) || typeof action !== "object") return action;
  if ("Key" in action && typeof action.Key === "object" && "Hid" in action.Key) {
    return { KeyWithModifier: [action.Key.Hid, mods] } as Action;
  }
  if ("KeyWithModifier" in action) {
    const [code, own] = action.KeyWithModifier;
    return { KeyWithModifier: [code, mergeModifiers(mods, own)] } as Action;
  }
  return action;
}


/** Your macros and tap patterns, by name, for the search. */
function useBehaviorEntries() {
  const { state } = useWorkbench();
  const wording = useWording();
  const { labels } = state;
  const { morse } = state.want;
  const macroOps = macroOpsOf(state);
  const morseProfiles = morseProfilesOf(state);
  return useMemo(() => {
    const decoded = decodeMacros(macroOps);
    return behaviorEntries({
      macros: macroOps.map((ops, index) => (ops.length > 0 ? macroPreview(decoded[index]) : null)),
      morse,
      title: (kind, index) => behaviorTitle(kind, index, { labels, profiles: morseProfiles, wording }),
      kindName: (kind) => termFor(LIBRARY_KINDS[kind].one, wording),
      describe: (kind, index) => labelAt(labels, kind, index)?.description ?? "",
    });
  }, [macroOps, morse, labels, morseProfiles, wording]);
}

export function PickKey({
  onPick,
  disabled = false,
  scope = "key",
  compact = false,
  offer = {},
  allow,
  current = null,
  follow,
  fill = false,
}: {
  onPick: (pick: Pick) => void;
  disabled?: boolean;
  /** What it fills: a whole key, one slot of a behavior or a plain key (pickKey.ts PickScope). */
  scope?: PickScope;
  /** The small picker inside a behavior's editor. */
  compact?: boolean;
  /** Which groups it offers (pickKey.ts PickOffer); the default is the key editor's. */
  offer?: PickOffer;
  /** Whether the caller takes this pick (a macro step never runs its own macro). */
  allow?: (pick: Pick) => boolean;
  /** The value being edited: its tile is bordered. */
  current?: Pick | null;
  /** What is being edited (a key and slot, a step): when it changes, the picker opens on `current`. */
  follow?: string;
  /** Compact, yet as tall as its place: a behavior editor's picker fills the pane it is in. */
  fill?: boolean;
}) {
  const { bundle, state } = useWorkbench();
  const os = useOs();
  const wording = useWording();
  const localeId = useSyncExternalStore(subscribeLocale, getLocaleId, getLocaleId);
  const capabilities = useCapabilities();
  const groups = useMemo(() => {
    const all = pickKeyGroups(LOCALES.find((locale) => locale.id === localeId) ?? activeLocale(), {
      userActions: bundle.boardProfile?.userActions,
      os,
      wording,
      has: { lighting: capabilities.has("lighting.state"), bluetooth: capabilities.has("bluetooth"), combos: capabilities.has("combos") },
    });
    if (offer.keys === false) return { main: [], more: [] };
    return { main: narrowTo(all.main, scope), more: narrowTo(all.more, scope) };
  }, [localeId, bundle.boardProfile, os, scope, offer.keys, wording, capabilities]);
  const behaviors = useBehaviorEntries();
  const [query, setQuery] = useState("");
  const [side, setSide] = useState<"left" | "right">("left");
  const [armed, setArmed] = useState<Set<Modifier>>(new Set());
  const [showMore, setShowMore] = useState(false);
  const [lit, setLit] = useState<string | null>(null);
  // The group at the top of the list: its chip is filled, as in GLIDE.
  const [inView, setInView] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const followScroll = () => {
    const list = scroller.current;
    if (!list) return;
    const sections = [...list.querySelectorAll<HTMLElement>("[data-group]")];
    // The group across the middle of the list (the top one at the start): what
    // the picker opened on is centred, so its group's chip is the one lit.
    const line = list.scrollTop === 0 ? 0 : list.scrollTop + list.clientHeight / 2;
    const top = sections.filter((section) => section.offsetTop - 8 <= line).at(-1) ?? sections[0];
    setInView(top?.dataset.group ?? null);
  };

  const layers = (layerMetadataOf(state) ?? [])
    .map((metadata, index) => ({ index, occupied: metadata.occupied, name: layerName(layerMetadataOf(state), index) }))
    .filter((layer) => layer.occupied);
  const searching = query.trim() !== "";
  // What the scope and the caller take: a tile neither takes is not shown.
  const scoped = offeredIn(scope);
  const offered = (tile: Tile) => scoped(tile) && (allow?.(tile.action) ?? true);
  const only = (list: Array<TileGroup | null>) =>
    list
      .filter((group): group is TileGroup => group !== null)
      .map((group) => ({ ...group, tiles: group.tiles.filter(offered) }))
      .filter((group) => group.tiles.length > 0);
  const found = searching
    ? only([
        searchesGroup(offer, "layers") ? layerTiles(layers, query) : null,
        searchesGroup(offer, "behaviors") ? behaviorTiles(behaviors, query) : null,
        ...searchTiles(groups, query),
      ])
    : only([...groups.main, ...(showMore ? groups.more.map((group) => ({ ...group, name: `All keys · ${group.name}` })) : [])]);
  const listedBehaviors = listsGroup(offer, "behaviors") ? (only([allBehaviorTiles(behaviors)])[0] ?? null) : null;
  const moreCount = groups.more.reduce((count, group) => count + group.tiles.length, 0);
  const first = found[0]?.tiles[0];
  const withModifiers = scope !== "keycode";
  const mods = armedModifiers(side, armed);

  // On a key (A, Alt+F4) the chips add or remove a modifier on it, as GLIDE's
  // do; on anything else they arm a modifier for the next key picked.
  const onKey = keyWithModifiers(current) !== null;
  const keyMods = keyWithModifiers(current)?.mods;
  const litMods = onKey ? new Set(MODIFIER_ORDER.filter((id) => keyMods?.[`${side}_${id}`])) : armed;
  const toggle = (modifier: Modifier) => {
    const next = onKey ? withModifierToggled(current, side, modifier) : null;
    if (next) return onPick(next);
    const nextArmed = new Set(armed);
    if (nextArmed.has(modifier)) nextArmed.delete(modifier);
    else nextArmed.add(modifier);
    setArmed(nextArmed);
  };
  const pick = (tile: Tile) => {
    onPick(tile.action === "Transparent" ? "Transparent" : withArmed(tile.action, mods));
    setArmed(new Set());
  };
  const jump = (id: string) => {
    const target = scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`);
    if (!target || !scroller.current) return;
    scroller.current.scrollTo({ top: target.offsetTop - 4, behavior: "smooth" });
    setLit(id);
    window.setTimeout(() => setLit(null), 900);
  };

  // The value being edited, and opening on it when what is edited changes.
  const picked = tileFor([...groups.main, ...groups.more, ...(listedBehaviors ? [listedBehaviors] : [])], current);
  const pickedInMore = picked !== null && groups.more.includes(picked.group);
  // A fresh object each time, so the scroll runs even when nothing else re-renders.
  const [scrollTo, setScrollTo] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (follow === undefined) return;
    // The chips start on the side the key's modifiers are on.
    setSide(chipsFor(current)?.side ?? "left");
    setArmed(new Set());
    if (!picked) return;
    setQuery("");
    if (pickedInMore) setShowMore(true);
    setScrollTo({ id: picked.tile.id });
    // Only what is edited moves the picker, never the value changing under a pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow]);
  useLayoutEffect(() => {
    const list = scroller.current;
    if (!list || !scrollTo) return;
    const tile = list.querySelector<HTMLElement>(`[data-tile="${CSS.escape(scrollTo.id)}"]`);
    if (!tile) return;
    list.scrollTo({ top: Math.max(0, tile.offsetTop - (list.clientHeight - tile.offsetHeight) / 2) });
  }, [scrollTo, showMore]);

  return (
    <div
      inert={disabled}
      className={cx(
        "flex min-h-0 flex-col",
        compact ? cx("gap-2", fill ? "flex-1" : "max-h-80") : "flex-1 gap-2.5",
        disabled && "pointer-events-none opacity-40",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {withModifiers && <ModifierChips side={side} onSide={setSide} lit={litMods} onToggle={toggle} onKey={onKey} compact={compact} />}
        <div className="relative min-w-48 flex-1">
          <SearchIcon size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-mute" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && first) {
                event.preventDefault();
                pick(first);
              }
            }}
            placeholder={scope === "keycode" ? "Search keys…" : "Search keys, symbols, layers, behaviors…"}
            aria-label="Search keys"
            className={cx(
              "w-full rounded-xl border border-line-strong bg-hover pr-4 pl-10 text-ui text-ink placeholder:text-mute focus:border-accent focus:outline-none",
              compact ? "h-8" : "h-[38px]",
            )}
          />
          {searching && first && (
            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-caption text-faint">
              ↵ {first.label}
            </span>
          )}
        </div>
      </div>
      {withModifiers && (onKey || !compact) && (
        <p className="text-small text-mute">
          {onKey
            ? termFor("pick.modsOnKey", wording)
            : armed.size > 0
            ? `Now click a key: ${chordText(mods, os)} goes with it (not with layers or actions).`
            : "For combinations like Shift+A: click a modifier first, then the key."}
        </p>
      )}
      {!searching && groups.main.some((group) => group.chip) && (
        <div className={cx("flex gap-1.5 overflow-x-auto border-b border-line", compact ? "pb-2" : "pb-4")}>
          {groups.main
            .filter((group) => group.chip)
            .map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => jump(group.id)}
                aria-current={(inView ?? groups.main[0]?.id) === group.id ? "true" : undefined}
                className={cx(
                  "flex h-6 shrink-0 cursor-pointer items-center rounded-full border px-2.5 text-small font-semibold transition-colors",
                  (inView ?? groups.main[0]?.id) === group.id
                    ? "border-accent bg-accent-fill text-on-accent"
                    : "border-line-strong bg-hover text-mute hover:text-ink",
                )}
              >
                {group.chip}
              </button>
            ))}
        </div>
      )}
      <div ref={scroller} onScroll={followScroll} className="relative min-h-0 flex-1 overflow-y-auto pr-1">
        {searching && found.length === 0 && <p className="py-6 text-center text-body text-faint">Nothing matches “{query}”.</p>}
        <div className={cx("flex flex-col", compact ? "gap-3" : "gap-4")}>
          {!searching && listsGroup(offer, "layers") && <ListedLayers key={follow} layers={layers} offered={offered} current={layerChoice(current, "tap")} onPick={pick} />}
          {!searching && <ListedBehaviors group={listedBehaviors} picked={picked?.tile.id} onPick={pick} />}
          {found.map((group) => (
            <section key={group.id + group.name} data-group={group.id} className="flex flex-col gap-2">
              <h3
                className={cx(
                  "font-semibold uppercase tracking-widest transition-colors duration-300",
                  compact ? "text-caption" : "text-small",
                  lit === group.id ? "text-accent" : "text-mute",
                )}
              >
                {group.name}
              </h3>
              <GroupTiles group={group} compact={compact} picked={picked?.tile.id} onPick={pick} />
            </section>
          ))}
          {!searching && moreCount > 0 && (
            <button
              type="button"
              onClick={() => setShowMore(!showMore)}
              className="self-start cursor-pointer rounded-lg border border-dashed border-line-strong px-3 py-1.5 text-body font-semibold text-mute hover:text-ink"
            >
              {showMore ? "Fewer keys" : `All keys: ${moreCount} more`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The compact picker for a plain key (a macro step, a pointing key). */
export function PickKeycode({ onPick }: { onPick: (code: HidKeyCode) => void }) {
  return (
    <PickKey
      compact
      scope="keycode"
      onPick={(pick) => {
        const code = typeof pick === "object" && "Key" in pick && typeof pick.Key === "object" && "Hid" in pick.Key ? pick.Key.Hid : null;
        if (code) onPick(code);
      }}
    />
  );
}

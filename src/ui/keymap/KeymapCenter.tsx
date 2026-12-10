// The keyboard on the keymap screen: the layer heading, the canvas with its
// selection, drag-to-move, copy and paste, the key quick menu, the hover card
// and a key's details (KeyDetails.tsx). Keys are edited below it
// (KeyEditor.tsx); trackpads and encoders in SideInspector.tsx. Several keys can be selected (useKeySelection.ts): the
// last one is the key the editor, the quick menu, copy and paste work on; arrow keys walk it (useArrowKeys.ts). Over the canvas, the clipboard bar
// (ui/clipboard/ClipboardBar.tsx) above the pill; pointing at its Paste outlines the keys a paste would overwrite.

import { useEffect, useMemo, useRef, useState } from "react";

import type { KeyView } from "../../model/keyboard";
import { BoardWell, KeyboardCanvas } from "../KeyboardCanvas";
import type { KeyDecor } from "../KeyboardCanvas";

import { keyFace, specialKind } from "../keyface/keyFace";
import { PREFERENCES, detectOs, usePreference } from "../preferences";
import { appShortcut } from "../keyface/modifiers";
import { useFaceContext } from "../keyface/useFaceContext";
import { keyAddressLabel } from "../key-address";

import { isDrafted, lightingBaseFor, lightingDraftFor, pointingDraftDirty } from "../../workbench";
import { useWorkbench } from "../state";
import { stagedBetween } from "../../model/lighting/compare";

import { effectAnim, effectColor } from "../lighting/decor";
import { isDark } from "../../model/lighting/effect";
import { RowMenu, type MenuEntry } from "../RowMenu";
import { KeyHoverCard } from "./KeyHoverCard";
import { KeyMenuLight } from "./KeyMenuLight";
import { KeyDetails } from "./KeyDetails";
import { CanvasPill } from "./CanvasPill";
import { ClipboardBar } from "../clipboard/ClipboardBar";
import { pasteBlocked, pasteLabel } from "../clipboard/clipBar";
import { useMagicClipboard } from "../clipboard/useMagicClipboard";
import { CarriedKey } from "./CarriedKey";
import { useKeyMoves } from "./useKeyMoves";
import { useArrowKeys } from "./useArrowKeys";
import { useKeySelection } from "./useKeySelection";
import { selectedKeys, selectionShowing } from "../../model/key-selection";
import { useLightView } from "./lightView";
import { LightsButton } from "./LightsButton";
import { beginStroke } from "../draft/useHistory";
import { shownColor, type KeyLight } from "../../model/lighting/key-light";
import { useKeyLights } from "./useKeyLights";
import { cssEmissiveRgb } from "../../model/lighting/color";
import { useKeyClipboard } from "./useKeyClipboard";
import {
  activePointingDevices,
  activePointingOverrides,
  pointingModeKind,
} from "../../model/pointing";

import { useCapabilities } from "../use-capabilities";
import { useKeyText } from "../useKeyText";
import { useTerms } from "../terms";
import { keysOnLayer, useHoveredBehavior } from "../behaviors/hoveredBehavior";
import { drawnAddOns } from "../../model/boards/add-ons";

export function KeymapCenter() {
  const keyText = useKeyText();
  const { bundle, state, dispatch, io } = useWorkbench();
  const face = useFaceContext();
  const highlightSpecial = usePreference(PREFERENCES.highlightSpecialKeys);
  const shiftedEverywhere = usePreference(PREFERENCES.shiftedCharacters) === "all";
  const capabilities = useCapabilities();
  const cols = bundle.caps.num_cols;
  const layer = state.want.layers[state.uiLayer];
  const layerLightingAvailable = capabilities.has("lighting.scenes") || capabilities.has("lighting.compiled");
  const [showLighting, setShowLighting] = useState(true);
  const moves = useKeyMoves();
  const { drag, keyboardMove } = moves;
  const [keyMenu, setKeyMenu] = useState<{ x: number; y: number; key: KeyView } | null>(null);
  const [details, setDetails] = useState<{ key: KeyView; layer: number } | null>(null);
  const [hovered, setHovered] = useState<KeyView | null>(null);
  const latestStateRef = useRef(state);
  useEffect(() => {
    latestStateRef.current = state;
  });
  const pointingDevices = state.want.pointing
    ? activePointingDevices(state.want.pointing)
    : [];
  const pointingOverrides = state.want.pointing
    ? activePointingOverrides(state.want.pointing)
    : [];
  const pointingModeFor = (deviceId: number) =>
    pointingOverrides.find(
      (entry) => entry.layer === state.uiLayer && entry.device_id === deviceId,
    )?.mode ?? pointingDevices.find((entry) => entry.device_id === deviceId)?.mode;

  // A copy or paste refused, in the pill until the next copy or paste.
  const [clipMessage, setClipMessage] = useState<string | null>(null);
  const clipboard = useKeyClipboard(latestStateRef, setClipMessage);
  const magic = useMagicClipboard();
  const term = useTerms();
  const [pastePreview, setPastePreview] = useState(false);
  const pasteTargets = useMemo(
    () => new Set(pastePreview ? clipboard.pasteTargets().map(({ row, col }) => `${row},${col}`) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pastePreview, clipboard.held, state.selection, state.uiLayer],
  );

  // The layer's staged scene, previewed under the legends so bindings and
  // lighting can be judged together; the Key lighting tab paints it.
  const light = useLightView();
  // The touchpad modules this layout fits, where the board's profile places them (ADR 0028).
  const addOns = useMemo(() => drawnAddOns(bundle.boardProfile?.addOns ?? [], state.modules), [bundle.boardProfile, state.modules]);
  const chosen = useKeySelection(light.selecting ? "many" : null);
  useArrowKeys();

  const keyboardActivateKey = (key: KeyView, event: React.KeyboardEvent) => {
    if (event.key === "Escape") return moves.keyboardStep(key, event);
    if (chosen.activate(key, event)) return moves.cancelKeyboardMove();
    if (event.key === "Enter") dispatch({ type: "select", selection: { type: "key", row: key.row, col: key.col } });
    else moves.keyboardStep(key, event);
  };
  const lights = useKeyLights();
  // The lit board shows the layer's lighting whatever the switch says.
  const lit = light.open || (layerLightingAvailable && showLighting);
  // The layer's lights with the firmware's compiled cells under them, as the
  // keyboard shows them, and while trying out the try-out lights over them.
  const sceneEffects = lit ? lights.shown : null;
  const sceneStaged = useMemo(
    () =>
      lit ? stagedBetween(lightingDraftFor(state, state.uiLayer), lightingBaseFor(state, state.uiLayer)) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lit, state.want.scenes, state.base.scenes, state.uiLayer],
  );

  const hoveredRow = useHoveredBehavior();
  const usedKeys = useMemo(() => (hoveredRow ? keysOnLayer(hoveredRow.places, state.uiLayer) : null), [hoveredRow, state.uiLayer]);

  const decorFor = (key: KeyView): KeyDecor => {
    const action = layer?.[key.row * cols + key.col];
    const stagedBinding = isDrafted(state, { kind: "key", layer: state.uiLayer, offset: key.row * cols + key.col });
    const scene =
      sceneEffects && key.ledId !== undefined ? sceneEffects.get(key.ledId) : undefined;
    // A light that is off (black) leaves the key as it is: its own face and special colour.
    const sceneEffect = scene && !isDark(scene) ? scene : undefined;
    const glyph = action !== undefined ? keyFace(action, state.want.morse, face) : { text: "" };
    // As in GLIDE: what Shift types shows on the base layer, or on every layer.
    if (!shiftedEverywhere && state.uiLayer !== 0) glyph.top = undefined;
    // A key with no binding at all shows the board's label.
    if (action === undefined && key.label) {
      glyph.text = key.label;
      glyph.dim = true;
    }
    const selected =
      state.selection?.type === "key" &&
      state.selection.row === key.row &&
      state.selection.col === key.col;
    const moveDestination = drag?.destination ?? keyboardMove?.destination;
    const dropTarget =
      moveDestination?.row === key.row && moveDestination.col === key.col;
    const source = drag?.source ?? keyboardMove?.source;
    const lifted = source?.row === key.row && source.col === key.col;
    const keyboardMoveHint = keyboardMove
      ? lifted
        ? " Picked up; press Space to put it back."
        : " Press Space to swap it with this key."
      : " Press Space to pick it up and swap it with another key.";
    const among = chosen.count > 1 && chosen.has(key);
    return {
      glyph,
      ariaLabel: `${keyText.layer(state.uiLayer)}, row ${key.row}, column ${key.col}: ${
        action === undefined ? "unavailable" : keyText.describe(action)
      }.${among ? ` Selected with ${chosen.count - 1} more.` : ""}${keyboardMoveHint}`,
      ariaKeyShortcuts: `Enter Space Escape Control+Enter Meta+Enter Shift+Enter${selected ? " Control+C Meta+C Control+V Meta+V" : ""}`,
      selected,
      inSelection: among && !selected,
      highlight: dropTarget,
      usedBy: usedKeys?.has(`${key.row},${key.col}`) ?? false,
      pasteTarget: pasteTargets.has(`${key.row},${key.col}`),
      lifted,
      special: highlightSpecial && action !== undefined ? specialKind(action, face) : undefined,
      ...(light.open
        ? {
            lit: litKey(key),
          }
        : { fill: sceneEffect ? effectColor(sceneEffect) : undefined, fillAnim: sceneEffect ? effectAnim(sceneEffect) : undefined }),
      staged:
        stagedBinding ||
        (key.ledId !== undefined && (sceneStaged?.has(key.ledId) ?? false)),
    };
  };

  /** Paint gives a key the Key lighting tab's light, on the layer shown; a stroke is one undo step. */
  const paintKey = (key: KeyView, brush: KeyLight) => {
    if (key.ledId !== undefined) lights.paint(brush, key.ledId);
  };

  /** A key on the lit board: its LED's colour (a lock light lit, a battery above its level) and
   *  effect; while trying out, its try-out light over its stored one. */
  function litKey(key: KeyView): KeyDecor["lit"] {
    if (key.ledId === undefined) return {};
    const shown = lights.shownOf(key.ledId);
    const color = shownColor(shown);
    const effect = lights.shown.get(key.ledId);
    return { led: color ? cssEmissiveRgb(color) : undefined, anim: shown.kind === "color" && effect ? effectAnim(effect) : undefined };
  }

  // The keys Copy in a key's menu takes: the selection when the key is in it, else the key.
  const copiedWith = (key: KeyView) => {
    const chosen = selectedKeys(state.selection);
    return chosen.some((each) => each.row === key.row && each.col === key.col) ? chosen : [key];
  };

  // The key's quick menu, as in GLIDE: what it is, its light's colour on a
  // board that stores lights, then copy, paste and clear.
  const keyMenuItems = (key: KeyView): MenuEntry[] => {
    const bound = layer?.[key.row * cols + key.col] ?? "No";
    const led = lights.writable ? key.ledId : undefined;
    const copying = copiedWith(key).length;
    const held = clipboard.held;
    const light: MenuEntry[] =
      led === undefined
        ? []
        : [{ heading: term("keyLight.color") }, { key: "light", content: <KeyMenuLight led={led} lights={lights} onPicked={() => setKeyMenu(null)} /> }, "-"];
    return [
      { heading: `${keyAddressLabel(key)} · ${keyText.describe(bound)}` },
      ...light,
      { id: "copy", label: copying > 1 ? term("clip.copyMany", { count: copying }) : term("clip.copyOne"), hint: appShortcut("C", detectOs()) },
      held && held.kind !== "keys"
        ? { id: "paste", label: pasteLabel(held.kind, held.count, term), disabled: true, reason: pasteBlocked(held, "keys", term) ?? undefined }
        : {
            id: "paste",
            label: (held?.count ?? 0) > 1 ? term("clip.pasteMany", { count: held?.count ?? 0 }) : term("clip.pasteOne"),
            hint: appShortcut("V", detectOs()),
          },
      ...(clipboard.styleEntry ? [clipboard.styleEntry] : []),
      { id: "details", label: term("keyMenu.details") },
      "-",
      {
        id: "transparent",
        label: term("keyMenu.transparent"),
        disabled: bound === "Transparent",
        reason: "It already is",
      },
      { id: "clear", label: term("keyMenu.clear"), danger: true, disabled: bound === "No", reason: "It does nothing already" },
    ];
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col max-lg:min-h-[380px] max-sm:min-h-[290px]">
      <BoardWell
        model={bundle.model}
        flush
        top={
          <div className="flex flex-col items-center gap-2">
            {clipboard.held && (
              <ClipboardBar
                held={clipboard.held}
                selected={selectedKeys(state.selection).length}
                copied={clipboard.selectionCopied}
                onCopy={() => clipboard.run("copy", state.selection)}
                onPaste={() => {
                  const held = clipboard.held;
                  if (held?.kind === "keys") clipboard.run("paste", state.selection);
                  else if (held) void magic.paste(held.kind);
                }}
                onPreview={setPastePreview}
              />
            )}
            <CanvasPill message={moves.status() ?? clipMessage} hint={!clipboard.held} />
          </div>
        }
        tools={
          <>
            {hovered && !drag && <KeyHoverCard keyView={hovered} />}
            <LightsButton shown={layerLightingAvailable ? showLighting : undefined} onShown={setShowLighting} />
          </>
        }
      >
        <KeyboardCanvas
          model={bundle.model}
          className="h-full w-full"
          decorFor={decorFor}
          encoderDecorFor={(enc) => ({
            selected:
              state.selection?.type === "encoder" &&
              state.selection.id === enc.id,
            staged: isDrafted(state, { kind: "encoder", layer: state.uiLayer, id: enc.id }),
          })}
          pointingDeviceDecorFor={(device) => {
            const mode = pointingModeFor(device.id);
            return {
              selected:
                state.selection?.type === "pointing" &&
                state.selection.id === device.id,
              staged: pointingDraftDirty(state),
              mode: mode ? pointingModeKind(mode) : "Unavailable",
            };
          }}
          onKeyContextMenu={(key, event) => {
            dispatch({ type: "select", selection: selectionShowing(state.selection, key) });
            // From the keyboard (the menu key, Shift+F10) there is no pointer: open by the key.
            const fromKeyboard = event.clientX === 0 && event.clientY === 0;
            const box = (event.currentTarget as Element).getBoundingClientRect();
            setKeyMenu(
              fromKeyboard ? { x: box.left, y: box.bottom + 4, key } : { x: event.clientX, y: event.clientY, key },
            );
          }}
          onKeyHover={setHovered}
          onKeyPointerDown={(key, event) => {
            moves.cancelKeyboardMove();
            // A secondary click opens the quick menu, which selects for itself.
            if (chosen.press(key, event) || chosen.secondary(event)) return;
            if (light.brush) {
              beginStroke(dispatch);
              paintKey(key, light.brush);
            } else dispatch({ type: "select", selection: { type: "key", row: key.row, col: key.col } });
          }}
          onKeyPointerEnter={(key, event) => {
            if (!(event.buttons & 1) || chosen.cross(key)) return;
            if (light.brush) paintKey(key, light.brush);
          }}
          onKeyKeyboardActivate={keyboardActivateKey}
          onKeyFocus={moves.keyboardFocus}
          onKeyDragChange={moves.dragChange}
          keyDraggable={() => !light.brush && !chosen.dragSelects()}
          onKeyDrop={moves.dragDrop}
          onEncoderPointerDown={(enc) => {
            dispatch({ type: "select", selection: { type: "encoder", id: enc.id } });
          }}
          onPointingDeviceActivate={(device) => {
            dispatch({ type: "select", selection: { type: "pointing", id: device.id } });
          }}
          addOns={addOns}
          onBackgroundPointerDown={() => {
            moves.cancelKeyboardMove();
            // A Paint drag can start off the keys too: it is still one stroke.
            if (light.brush) beginStroke(dispatch);
            dispatch({ type: "select", selection: null });
          }}
        />
      </BoardWell>
      {drag && moves.carry && (
        <CarriedKey
          carry={moves.carry}
          glyph={keyFace(layer?.[drag.source.row * cols + drag.source.col] ?? "No", state.want.morse, face)}
          over={drag.destination !== null}
        />
      )}
      {keyMenu && (
        <RowMenu
          x={keyMenu.x}
          y={keyMenu.y}
          label={`Key ${keyAddressLabel(keyMenu.key)}`}
          width={250}
          items={keyMenuItems(keyMenu.key)}
          onClose={() => setKeyMenu(null)}
          onAction={(id) => {
            const target = keyMenu.key;
            const selection = { type: "key" as const, row: target.row, col: target.col };
            if (id === "copy") clipboard.run(id, copiedWith(target).length > 1 ? selectionShowing(state.selection, target) : selection);
            else if (id === "paste" || id === "pasteStyle") clipboard.run(id, selection);
            else if (id === "details") setDetails({ key: target, layer: state.uiLayer });
            else if (id === "transparent") void io.setKey(state.uiLayer, target.row, target.col, "Transparent");
            else if (id === "clear") void io.setKey(state.uiLayer, target.row, target.col, "No");
          }}
        />
      )}
      {details && <KeyDetails keyView={details.key} layer={details.layer} onClose={() => setDetails(null)} />}
    </div>
  );
}


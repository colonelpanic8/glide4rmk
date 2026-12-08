// The words the app uses for its own parts, in two voices: technical (the RMK
// and Rynk terms) and friendly (plain descriptions of what the thing does).
// One table drives both, so no screen hard-codes either, and the choice is a
// browser-local preference.
//
// Technical is today's wording and the default. The friendly names are
// proposals, meant to be edited here and nowhere else.
//
// Two layers decide the voice, as GLIDE's Terminology does (ADR 0040): Settings
// saves the default, and a Friendly | RMK pill on a screen (WordingPill.tsx)
// changes it for every screen while this keyboard or file is open, never saved.
// Saving a default in Settings ends the pill's choice.

import { useSyncExternalStore } from "react";
import { SETTING_KEYS, createSetting } from "./settings";
import { createWorkbenchStore } from "./workbench-store";

export type Wording = "technical" | "friendly";

export const DEFAULT_WORDING: Wording = "technical";

/** The two voices, as Settings and the pill name them. */
export const WORDING_CHOICES: ReadonlyArray<{ value: Wording; label: string; title: string }> = [
  { value: "friendly", label: "Friendly", title: "Plain words, like Tap patterns" },
  { value: "technical", label: "RMK", title: "RMK's and Rynk's own terms, like Morse" },
];

export interface Term {
  technical: string;
  friendly: string;
}

// Area names sit in the narrow rail, so they stay short in both voices.
export const TERMS = {
  "area.layout": { technical: "Keymap", friendly: "Layout" },
  "area.behaviors": { technical: "Behaviors", friendly: "Behaviors" },
  "area.device": { technical: "Device", friendly: "Keyboard" },
  "section.keymap": { technical: "Keymap", friendly: "Keys" },
  "section.combos": { technical: "Combos", friendly: "Combos" },
  "section.morse": { technical: "Morse", friendly: "Tap patterns" },
  "section.macros": { technical: "Macros", friendly: "Macros" },
  "section.forks": { technical: "Forks", friendly: "Conditional keys" },
  "section.profiles": { technical: "Profiles", friendly: "Tap timing" },
  "section.transforms": { technical: "Transforms", friendly: "Quick changes" },
  "section.device": { technical: "Device", friendly: "Keyboard" },
  "section.usage": { technical: "All your behaviors", friendly: "All your behaviors" },
  "section.live": { technical: "Live", friendly: "Live view" },
  // One of a library kind: "New tap pattern", "Fork 3".
  "kind.macro": { technical: "Macro", friendly: "Macro" },
  "kind.morse": { technical: "Morse", friendly: "Tap pattern" },
  "kind.fork": { technical: "Fork", friendly: "Conditional key" },
  "kind.profile": { technical: "Profile", friendly: "Tap timing" },
  // The timing a tap-hold follows when it names no profile (RMK's profile 255), and its keys that make a hold.
  "profile.default": { technical: "Default profile", friendly: "Keyboard default" },
  "profile.defaultSub": { technical: "Tap-holds without a profile, and profiles without keys", friendly: "For tap-holds without a timing of their own" },
  // When changes reach the keyboard (ADR 0010): the app's own words, the same in both voices.
  "send.draft": { technical: "Draft", friendly: "Draft" },
  "send.live": { technical: "Live", friendly: "Live" },
  // The keyboard a layout is for (Layout properties → Details).
  "layout.keyboard": { technical: "Keyboard", friendly: "Keyboard" },
  // Bluetooth host slots: RMK calls them profiles, which are not tap-timing profiles.
  "ble.profiles": { technical: "BLE profiles", friendly: "Bluetooth profiles" },
  "ble.profile": { technical: "Profile", friendly: "Bluetooth profile" },
  // The key picker: its tabs that are not one word in both voices (ActionEditor), and its group of keys that control the keyboard.
  "editor.dragToSwap": { technical: "Drag a card onto another to swap what they send.", friendly: "Drag a card onto another to swap them." },
  "editor.swapGrip": { technical: "Drag onto another card to swap (Alt + ↑/↓)", friendly: "Drag onto another card to swap what they do (Alt + ↑/↓)" },
  "pick.modsOnKey": { technical: "Click a modifier to add or remove it on the current key.", friendly: "Click a modifier to add or remove it on the current key." },
  "pick.toggleChip": { technical: "Toggle", friendly: "Toggle" },
  "pick.keys": { technical: "Keys", friendly: "Keys" },
  "pick.mods": { technical: "Mods", friendly: "Modifiers" },
  "keys.device": { technical: "Device", friendly: "Keyboard" },
  // The key picker's other tabs: RMK's groups, and plain ones.
  "pick.behavior": { technical: "Transparent or none", friendly: "Empty" },
  "pick.system": { technical: "System", friendly: "Keyboard" },
  "pick.lighting": { technical: "RGB", friendly: "Light keys" },
  // The Device screen (ui/device/): what the keyboard can do, and how it is connected. {count} is a number.
  "device.capabilities": { technical: "Capabilities", friendly: "What it can do" },
  "device.matrix": { technical: "Matrix", friendly: "Key grid" },
  "device.encoders": { technical: "Encoders", friendly: "Knobs" },
  "device.macroSpace": { technical: "Macro space", friendly: "Room for macros" },
  "device.leds": { technical: "LEDs", friendly: "Key lights" },
  "device.storage": { technical: "persistent storage", friendly: "keeps changes" },
  "device.lighting": { technical: "RGB lighting", friendly: "RGB lights" },
  "device.split": { technical: "split · {count}p", friendly: "{halves} halves" },
  "device.bluetooth": { technical: "BLE · {count} profiles", friendly: "Bluetooth · {count} profiles" },
  "device.bulk": { technical: "bulk transfer", friendly: "fast transfer" },
  "device.centralHalf": { technical: "central half", friendly: "main half" },
  "device.preferred": { technical: "Preferred output", friendly: "Typing goes to" },
  "device.followCable": { technical: "Auto-switch transport", friendly: "Follow the cable" },
  "device.followCableHint": {
    technical: "Plugging USB in prefers USB; unplugging prefers BLE again. Output keys still override it until the cable next moves.",
    friendly: "Plugging USB in switches typing to USB and unplugging hands it back to Bluetooth. Output keys still override it until the cable next moves.",
  },
  // The Bluetooth card: what you can do with a profile (its state stays RMK's word). {slot} is the profile's number.
  "ble.active": { technical: "selected", friendly: "in use" },
  "ble.switch": { technical: "Switch", friendly: "Type here" },
  "ble.switchTitle": { technical: "Make profile {slot} the active BLE connection", friendly: "Type to the computer paired on profile {slot}" },
  "ble.forget": { technical: "Clear bond", friendly: "Forget computer" },
  "ble.forgetTitle": { technical: "Clear the bond stored in profile {slot}", friendly: "Forget the computer paired on profile {slot}" },
  "ble.forgetAll": { technical: "Clear all", friendly: "Forget all" },
  "ble.forgetAllTitle": { technical: "Clear every host bond (split-half and dongle bonds stay)", friendly: "Forget every paired computer" },
  "ble.confirmForgetAll": { technical: "Confirm clear all", friendly: "Forget every computer" },
  "ble.peripherals": { technical: "Peripherals", friendly: "Other halves" },
  "ble.peripheral": { technical: "Peripheral {n}", friendly: "Half {n}" },
  // Lighting being edited (rules, background, lights on or off, effects): in the draft until Send.
  "rules.notSent": { technical: "not sent", friendly: "waits for Send" },
  "lighting.revert": { technical: "Revert", friendly: "Undo these changes" },
  // The start screen: a new layout file for a board, and the files it opens. {boards}: their names.
  "connect.newLayout": { technical: "New {board} layout", friendly: "New {board} layout" },
  "connect.files": { technical: "{boards} TOML or MoErgo JSON files.", friendly: "Layout files for {boards}: TOML or MoErgo JSON." },
  // A conditional lighting rule's cell: the LED in RMK's words, the key in plain ones.
  "lighting.ruleKey": { technical: "LED", friendly: "Key" },
  // Tap timing (a tap pattern's own, a profile's): RMK's words, and plain ones.
  "timing.mode": { technical: "Mode", friendly: "When a hold wins" },
  "timing.hold": { technical: "Hold timeout", friendly: "Hold after" },
  "timing.gap": { technical: "Gap timeout", friendly: "Next tap within" },
  "timing.unilateral": { technical: "Unilateral tap", friendly: "Same hand types the tap" },
  "timing.flow": { technical: "Flow tap", friendly: "Fast typing types the tap" },
  "timing.idle": { technical: "Flow-tap prior idle", friendly: "Typing pause before a hold" },
  "timing.quickTap": { technical: "Quick-tap timeout", friendly: "Tap again to repeat within" },
  "timing.oppositeHold": { technical: "Hold only for opposite hand", friendly: "Hold only with the other hand" },
  "timing.retro":{ technical: "Retro tap", friendly: "Tap when released alone" },
  "timing.release": { technical: "Hold trigger on release", friendly: "Decide on release" },
  "morse.timing": { technical: "Timing", friendly: "Timing" },
  // A profile's keys that can make it a hold (RMK's positional hold triggers), GLIDE's words in the friendly voice.
  "holdKeys.title": { technical: "Hold-trigger keys", friendly: "Which keys can make it a hold" },
  "holdKeys.hint": { technical: "Click keys to list them as positional hold triggers.", friendly: "Click keys to allow only those (for example the other hand)." },
  "holdKeys.every": { technical: "None listed: any key triggers a hold", friendly: "None selected: every key" },
  "holdKeys.inherit": { technical: "None listed: the board default's {count}", friendly: "None selected: the board default's {count}" },
  "holdKeys.some": { technical: "{count} listed", friendly: "Only {count}" },
  "holdKeys.room": { technical: "{used} of {capacity} entries used by all profiles", friendly: "{used} of {capacity} keys used by all your tap timings" },
  "holdKeys.otherHand": { technical: "Opposite hand ({hand})", friendly: "The other hand ({hand})" },
  "holdKeys.hand": { technical: "{hand} hand", friendly: "{hand} hand" },
  "holdKeys.clear": { technical: "Clear list", friendly: "Clear keys" },
  "holdKeys.unsupported": { technical: "This firmware has no positional hold triggers.", friendly: "This keyboard cannot choose which keys make a hold." },
  "holdKeys.unsupportedShort": { technical: "Not in this firmware", friendly: "Not on this keyboard" },
  "morse.does": { technical: "Action", friendly: "Does" },
  // What a key is bound to, in the key editor's behavior line.
  "behavior.tapHold": { technical: "Tap-hold", friendly: "Tap or hold" },
  "behavior.layerModTap": { technical: "Layer-mod-tap", friendly: "Layer and modifier on hold" },
  // Row menus in the lists (layers, combos, behaviors). Delete stays a plain word: it is also a key's name.
  "menu.rename": { technical: "Rename", friendly: "Rename" },
  "combo.edit": { technical: "Edit on the keyboard", friendly: "Edit on the keyboard" },
  "combo.name": { technical: "Combo name", friendly: "Combo name" },
  "combo.deleted": { technical: "Combo {name} deleted", friendly: "Combo {name} deleted" },
  // A slot or output with nothing in it yet.
  "action.none": { technical: "nothing yet", friendly: "nothing yet" },
  // How a key switches a layer (ui/keymap/layer-kinds.ts): RMK's names, and GLIDE's words.
  "layerKind.LayerOn": { technical: "Momentary (MO)", friendly: "While held" },
  "layerKind.LayerOn.hint": { technical: "LayerOn: the layer is active while the key is held", friendly: "The layer is on while the key is held" },
  "layerKind.HoldTap": { technical: "Layer-tap (LT)", friendly: "Hold layer, tap key" },
  "layerKind.HoldTap.hint": { technical: "TapHold with LayerOn on hold: pick the tap next", friendly: "Held: the layer. Tapped: a key you pick next" },
  "layerKind.OneShotLayer": { technical: "One-shot (OSL)", friendly: "Next key only" },
  "layerKind.OneShotLayer.hint": { technical: "OneShotLayer: active for the next key press", friendly: "The layer is on for the next key press" },
  "layerKind.LayerToggle": { technical: "Toggle (TG)", friendly: "Toggle" },
  "layerKind.LayerToggle.hint": { technical: "LayerToggle: each press turns the layer on or off", friendly: "Each press turns the layer on or off" },
  "layerKind.LayerToggleOnly": { technical: "To layer (TO)", friendly: "Switch to" },
  "layerKind.LayerToggleOnly.hint": { technical: "LayerToggleOnly: this layer on, every other off", friendly: "Turns the layer on and every other off" },
  "layerKind.how": { technical: "Layer action", friendly: "How it switches" },
  // Open with a layout open and no keyboard (ui/transfer-actions.ts, ADR 0047).
  "file.openAsk": { technical: "Open {name}?", friendly: "Open {name}?" },
  "file.openReplaces": {
    technical: "It takes the place of {name}. Changes since you opened it are lost unless you saved them.",
    friendly: "It takes the place of {name}. Changes since you opened it are lost unless you saved them.",
  },
  "file.openConfirm": { technical: "Open the file", friendly: "Open the file" },
  "file.couldNotOpen": { technical: "Could not open {name}", friendly: "Could not open {name}" },
  // The crash screen: an error while drawing the page (ui/CrashScreen.tsx, as GLIDE's).
  "crash.title": { technical: "Something went wrong", friendly: "Something went wrong" },
  "crash.kept": {
    technical: "GLIDE4RMK stopped on an error while rendering the page. Your layout as it was just before is kept: download it, reload the page and open it again.",
    friendly: "GLIDE4RMK ran into a problem and stopped. Your layout as it was just before is kept: download it, reload the page and open it again.",
  },
  "crash.nothingKept": {
    technical: "GLIDE4RMK stopped on an error while rendering the page. Reload the page to start again.",
    friendly: "GLIDE4RMK ran into a problem and stopped. Reload the page to start again.",
  },
  "crash.send": {
    technical: "Sending this text (error, stack and component stack) to the GLIDE4RMK maintainer helps fix it.",
    friendly: "Sending this text to the GLIDE4RMK maintainer helps fix it.",
  },
  "crash.copy": { technical: "Copy error", friendly: "Copy error" },
  "crash.download": { technical: "Download layout ({format})", friendly: "Download layout" },
  "crash.downloaded": { technical: "Downloaded {name}", friendly: "Downloaded {name}" },
  "crash.notDownloaded": { technical: "Could not download the layout: {reason}", friendly: "Could not download the layout: {reason}" },
  "crash.reload": { technical: "Reload", friendly: "Reload" },
  // A fork's parts: RMK's words, and plain ones.
  "fork.trigger": { technical: "Trigger", friendly: "Key" },
  "fork.negative": { technical: "Negative output", friendly: "Normally" },
  "fork.positive": { technical: "Positive output", friendly: "Becomes" },
  "fork.match": { technical: "Match any", friendly: "While any of these" },
  "fork.suppress": { technical: "Match none", friendly: "Unless any of these" },
  "fork.keep": { technical: "Kept modifiers", friendly: "Keep held" },
  // The fork's sentence: "When you press [key] with [Shift] held, it sends [this], otherwise [that]."
  "fork.whenPress": { technical: "When the trigger", friendly: "When you press" },
  "fork.withHeld": { technical: "is pressed with", friendly: "with" },
  "fork.held": { technical: "matched", friendly: "held" },
  "fork.sends": { technical: "it sends", friendly: "it sends" },
  "fork.otherwise": { technical: "otherwise", friendly: "otherwise" },
  "fork.wholeBinding": { technical: "Now {binding}. A pick replaces it.", friendly: "Now {binding}. Pick something to replace it." },
  "fork.more": { technical: "Other conditions", friendly: "More conditions" },
  "fork.pickHeld": { technical: "Pick a modifier to match", friendly: "Pick the modifier to hold" },
  // History, in the top bar.
  "history.covers": { technical: "Undo covers every change, in Draft and Live.", friendly: "Undo takes back any change, one at a time." },
  // Review & send: what is on the keyboard already.
  "review.atOnce": {
    technical: "The Device screen's Bluetooth, auto-switch and split latency write at once; the rest waits for Send.",
    friendly: "The Keyboard screen's Bluetooth and split settings save at once; the rest waits for Send.",
  },
  // RGB Lighting → Advanced, on a board whose status setups are Flows (ADR 0035). {board} is its name.
  "lighting.setupsInFlows": {
    technical: "{board} status setups in Flows",
    friendly: "Status lights for your {board}, in Flows",
  },
  // The scene-cell budget (RGB Lighting → Layers, RGB Studio): every layer's per-key lights share one table.
  "lighting.budget": {
    technical: "{used} of {capacity} scene cells, all layers",
    friendly: "{used} of {capacity} key lights, all layers together",
  },
  "lighting.budgetWith": {
    technical: "{used} of {capacity} scene cells with this, all layers",
    friendly: "{used} of {capacity} key lights with this, all layers together",
  },
  // Over the budget, the consequence first. {layers}: "Base (80), Lower (36) and Magic (44)"; {over}: the cells to free.
  "lighting.budgetOver": {
    technical: "Too many for the keyboard: {used} of {capacity} scene cells, all layers. Used by {layers}: clear a layer's lights, or light fewer keys, to free {over}.",
    friendly: "Too many for the keyboard: {used} of {capacity} key lights, all layers together. Used by {layers}: clear a layer's lights, or light fewer keys, to free {over}.",
  },
  "lighting.budgetOverWith": {
    technical: "This doesn't fit: {used} of {capacity} scene cells with this, all layers. Used by {layers}: clear a layer's lights, or light fewer keys, to free {over}.",
    friendly: "This doesn't fit: {used} of {capacity} key lights with this, all layers together. Used by {layers}: clear a layer's lights, or light fewer keys, to free {over}.",
  },
  // Send under way (the connection chip, Review & send): the layer lights go in chunks, then the keyboard stores them all at once.
  "send.cellsLeft": { technical: "Sending scene cells… {left} of {total} left", friendly: "Sending key lights… {left} of {total} left" },
  // The connection chip, after lights were sent to a split keyboard: what its other half shows (state.device.otherHalf).
  "send.otherHalfBehind": { technical: "Other half: old lights", friendly: "Other half has old lights" },
  "send.otherHalfBehindWhy": {
    technical:
      "The other half shows the lights it had: the keyboard stored the new ones, but its replication did not pass them on. The half you are connected to shows them.",
    friendly:
      "The other half still shows its old lights: the keyboard saved the new ones, but did not pass them on to it. The half you are connected to shows them.",
  },
  "send.otherHalfUnlinked": { technical: "Other half not linked", friendly: "Other half not connected" },
  "send.otherHalfUnlinkedWhy": {
    technical: "The other half is not linked to this one, so it shows the lights it had. It gets the new ones when it links again.",
    friendly: "The other half is not connected to this one, so it still shows its old lights. It gets the new ones when it connects again.",
  },
  "send.otherHalfCheck": { technical: "Check again", friendly: "Check again" },
  // The connection chip, when the keyboard still shows try-out lights (the overlay) while Try out is off.
  "tryOut.leftover": { technical: "Try-out lights on", friendly: "Tried-out lights still on" },
  "tryOut.leftoverWhy": {
    technical: "The keyboard shows try-out lights from earlier, over the stored lights, so clearing a layer does not reach them. They go at a restart, or with Clear.",
    friendly: "Lights you tried out earlier still show, over your saved lights, so clearing a layer won't remove them. They go when the keyboard restarts, or with Clear.",
  },
  "tryOut.clearFailed": {
    technical: "The try-out lights are still on: the keyboard did not clear the overlay.",
    friendly: "The tried-out lights are still on: the keyboard didn't clear them.",
  },
  "send.storing": {
    technical: "The keyboard is storing {total} scene cells…",
    friendly: "The keyboard is saving {total} key lights…",
  },
  // The RGB Overview (Layout properties, ADR 0068): what lights the keys, top source first, and what the keyboard holds.
  "rgb.overview": { technical: "RGB Overview", friendly: "All lights" },
  "rgb.overviewHelp": { technical: "The light sources, top one covers those below.", friendly: "What lights your keys. The top one covers those below." },
  "rgb.sources": { technical: "Light sources", friendly: "What's lit" },
  "rgb.status": { technical: "Lighting rules", friendly: "Status lights" },
  "rgb.statusLine": { technical: "{rules} rules on {keys} LEDs", friendly: "On {keys} keys" },
  "rgb.tryOut": { technical: "Overlay", friendly: "Tried-out lights" },
  "rgb.tryOutLine": { technical: "{keys} LEDs, until a restart", friendly: "On {keys} keys, until the keyboard restarts" },
  "rgb.layers": { technical: "Layer scenes", friendly: "Layer lights" },
  "rgb.layersLine": { technical: "{used} scene cells: {layers}", friendly: "On {layers}" },
  "rgb.withOverlay": { technical: "{effect}, overlay effect {overlay}", friendly: "{effect}, {overlay} on top" },
  "rgb.compiled": { technical: "{count} compiled, read-only", friendly: "{count} built in, always there" },
  "rgb.limits": { technical: "Limits", friendly: "What the keyboard holds" },
  "rgb.pool": { technical: "{used} of {capacity} scene styles", friendly: "{used} of {capacity} different lights" },
  "rgb.otherHalfCurrent": { technical: "Other half: current", friendly: "Other half has these lights" },
  "rgb.clearLayersAsk": { technical: "Clear every layer scene?", friendly: "Clear every layer's lights?" },
  "rgb.clearLayersBody": {
    technical: "{used} scene cells on {layers} go; rules stay. Undo brings them back.",
    friendly: "The lights on {layers} go; status lights stay. Undo brings them back.",
  },
  "rgb.clearStatusAsk": { technical: "Remove every lighting rule?", friendly: "Remove every status light?" },
  "rgb.clearStatusBody": {
    technical: "{rules} rules go; compiled rules stay. Undo brings them back.",
    friendly: "The status lights on {keys} keys go; built-in ones stay. Undo brings them back.",
  },
  // Where a change from the Overview went, after "{what} cleared " or "{what} turned off ".
  "rgb.cleared": { technical: "{what} cleared {where}", friendly: "{what} cleared {where}" },
  "rgb.turnedOff": { technical: "{what} turned off {where}", friendly: "{what} turned off {where}" },
  "rgb.onKeyboard": { technical: "on the keyboard", friendly: "on the keyboard" },
  "rgb.inDraft": { technical: "in the draft: press Send", friendly: "in the draft: press Send" },
  "rgb.inFile": { technical: "in the layout", friendly: "in the layout" },
  // RGB Studio (Layout properties, ADR 0050): an effect run as the firmware's effect program, or fitted to a layer's key lights.
  "studio.program": { technical: "Effect program", friendly: "Run on keyboard" },
  "studio.moving": { technical: "Breathe cells", friendly: "Moving" },
  "studio.still": { technical: "Solid cells", friendly: "Still frame" },
  "studio.lit": { technical: "{count} scene cells", friendly: "{count} keys lit" },
  "studio.replaces": {
    technical: "Replaces {layer}'s scene cells and status lights. LEDs the effect leaves dark show the effects and layers below.",
    friendly: "Replaces {layer}'s own key lights. Keys the effect leaves dark show the effects and layers below.",
  },
  "studio.put": {
    technical: "Sent to the keyboard: {effect} is on {layer}, {count} scene cells",
    friendly: "Sent to the keyboard: {effect} is on {layer}, {count} keys lit",
  },
  "studio.putDraft": {
    technical: "Added to the draft, press Send: {effect} goes on {layer}, {count} scene cells",
    friendly: "Added to the draft, press Send: {effect} goes on {layer}, {count} keys lit",
  },
  // RGB Studio on firmware without the Custom effect: said, not a quiet fallback. {effects} is "12 effects" or "no effects".
  "studio.noCustom": {
    technical: "This firmware has {effects}; Custom needs a build with it. Until then the effect goes on a layer's scene cells, drawn over the running effect.",
    friendly: "This keyboard's firmware has {effects}; running an effect as it is needs a build with Custom. Until then it goes on a layer's key lights, over the keyboard's own effect.",
  },
  "studio.effectOff": { technical: "Turn the effect off", friendly: "Turn the keyboard's effect off" },
  "studio.effectOffWhy": {
    technical: "With the effect off, the stored scene cells show alone.",
    friendly: "With it off, the key lights show alone.",
  },
  "studio.effectOffDraft": {
    technical: "Added to the draft, press Send: the effect goes off and the scene cells show alone",
    friendly: "Added to the draft, press Send: the keyboard's effect goes off and the key lights show alone",
  },
  "studio.effectOffDone": {
    technical: "The effect is off: the scene cells show alone",
    friendly: "The keyboard's effect is off: the key lights show alone",
  },
  "studio.run": { technical: "Load and run as Custom", friendly: "Run on the keyboard" },
  "studio.runs": {
    technical: "Loads the program in place of the keyboard's and selects the Custom effect, which runs it on every frame. RGB Effects' speed and brightness still apply.",
    friendly: "Replaces the keyboard's own effect and switches to it. It keeps running with the app closed; speed and brightness in RGB Effects still apply.",
  },
  "studio.ran": { technical: "{effect} runs as the Custom effect", friendly: "{effect} runs on the keyboard" },
  "studio.ranDraft": {
    technical: "{effect} waits in the draft: Send loads it and selects Custom",
    friendly: "{effect} waits in the draft: Send puts it on the keyboard",
  },
  // A key's slots (key editor, hover card, Key details) and the parts of its report (ADR 0041).
  "slot.tap": { technical: "Tap action", friendly: "When tapped" },
  "slot.hold": { technical: "Hold action", friendly: "When held" },
  "slot.doubleTap": { technical: "Double-tap action", friendly: "When pressed twice" },
  "details.uses": { technical: "Uses", friendly: "Uses" },
  "details.reachedFrom": { technical: "Activated by", friendly: "Reached from" },
  "details.light": { technical: "RGB", friendly: "Key light" },
  // How a behavior is used (the library's rows, All your behaviors, ADR 0053). {count} is a number.
  "usage.times": { technical: "{count}×", friendly: "{count}×" },
  "usage.notUsed": { technical: "not used", friendly: "not used" },
  "usage.onlyUnused": { technical: "only unused use it", friendly: "used only by unused ones" },
  "usage.countNotUsed": { technical: "{count} not used", friendly: "{count} not used" },
  "usage.usedBy": { technical: "Used by", friendly: "Used by" },
  "usage.selectNotUsed": { technical: "Select all not used ({count})", friendly: "Select all not used ({count})" },
  "usage.deleteNotUsed": { technical: "Delete {count} not used", friendly: "Delete {count} not used" },
  // The key clipboard: the key menu, and what the canvas says after Ctrl or Command with C or V. {count} is two or more.
  "clip.copyOne": { technical: "Copy binding", friendly: "Copy this key" },
  "clip.copyMany": { technical: "Copy {count} bindings", friendly: "Copy these {count} keys" },
  "clip.pasteOne": { technical: "Paste binding", friendly: "Paste on this key" },
  "clip.pasteMany": { technical: "Paste {count} bindings", friendly: "Paste {count} keys here" },
  "clip.copied": { technical: "Copied {count} bindings from {layer}.", friendly: "Copied {count} keys from {layer}." },
  "clip.pasted": { technical: "Pasted {count} bindings on {layer}.", friendly: "Pasted {count} keys on {layer}." },
  // The clipboard bar over the canvas and its closed chip. {count} is two or more.
  "clip.one": { technical: "1 binding", friendly: "1 key" },
  "clip.many": { technical: "{count} bindings", friendly: "{count} keys" },
  "clip.chip": { technical: "Clipboard: {what}", friendly: "Clipboard: {what}" },
  "clip.uses": { technical: "+{count} behaviors", friendly: "with {count} behaviors they use" },
  "clip.usesOne": { technical: "+1 behavior", friendly: "with a behavior it uses" },
  "clip.barCopied": { technical: "✓ Copied", friendly: "✓ Copied" },
  "clip.barPasteOne": { technical: "Paste binding", friendly: "Paste the key" },
  "clip.barPasteMany": { technical: "Paste {count} bindings", friendly: "Paste {count} keys" },
  "clip.pasteWhereOne": { technical: "Select a key to paste on", friendly: "Select a key to paste on" },
  "clip.pasteWhere": {
    technical: "Select the key where the top-left copied binding goes",
    friendly: "Select the key where the top-left copied key goes",
  },
  "clip.clear": { technical: "Clear clipboard", friendly: "Clear clipboard" },
  "clip.close": { technical: "Close the clipboard bar", friendly: "Close the clipboard bar" },
  "clip.open": { technical: "Show the clipboard", friendly: "Show the clipboard" },
  // What else the Magic Clipboard holds, and where it pastes. {count} is two or more.
  "clip.layerOne": { technical: "1 layer", friendly: "1 layer" },
  "clip.layerMany": { technical: "{count} layers", friendly: "{count} layers" },
  "clip.comboOne": { technical: "1 combo", friendly: "1 combo" },
  "clip.comboMany": { technical: "{count} combos", friendly: "{count} combos" },
  "clip.behaviorOne": { technical: "1 behavior", friendly: "1 behavior" },
  "clip.behaviorMany": { technical: "{count} behaviors", friendly: "{count} behaviors" },
  "clip.pasteLayerOne": { technical: "Paste layer", friendly: "Paste layer" },
  "clip.pasteLayerMany": { technical: "Paste {count} layers", friendly: "Paste {count} layers" },
  "clip.pasteComboOne": { technical: "Paste combo", friendly: "Paste combo" },
  "clip.pasteComboMany": { technical: "Paste {count} combos", friendly: "Paste {count} combos" },
  "clip.pasteBehaviorOne": { technical: "Paste behavior", friendly: "Paste behavior" },
  "clip.pasteBehaviorMany": { technical: "Paste {count} behaviors", friendly: "Paste {count} behaviors" },
  "clip.copyLayer": { technical: "Copy layer", friendly: "Copy layer" },
  "clip.copyCombo": { technical: "Copy combo", friendly: "Copy combo" },
  "clip.copyBehavior": { technical: "Copy behavior", friendly: "Copy behavior" },
  "clip.noRoom": {
    technical: "This keyboard has {used} layers in use; adding {count} would go over its {max}. Delete a layer first, or copy fewer.",
    friendly: "This keyboard has {used} layers in use; adding {count} would go over its {max}. Delete a layer first, or copy fewer.",
  },
  "clip.copyChosen": { technical: "Copy selected", friendly: "Copy selected" },
  "clip.pastedWhat": { technical: "Pasted {what}.", friendly: "Pasted {what}." },
  "clip.copyPicked": { technical: "Copy {what}", friendly: "Copy {what}" },
  "clip.picked": { technical: "{what} selected", friendly: "{what} selected" },
  "clip.unpick": { technical: "Clear the selection", friendly: "Clear the selection" },
  "clip.names": { technical: "What is on the clipboard", friendly: "What is on the clipboard" },
  "clip.empty": { technical: "The clipboard is empty: copy something first", friendly: "The clipboard is empty: copy something first" },
  "clip.elsewhereOne": { technical: "The clipboard holds {what}: paste it {where}", friendly: "The clipboard holds {what}: paste it {where}" },
  "clip.elsewhereMany": { technical: "The clipboard holds {what}: paste them {where}", friendly: "The clipboard holds {what}: paste them {where}" },
  "clip.whereKeys": { technical: "with a key selected", friendly: "with a key selected" },
  "clip.whereLayers": { technical: "under the layer list", friendly: "under the layer list" },
  "clip.whereCombos": { technical: "in the combo list", friendly: "in the combo list" },
  "clip.whereBehaviors": { technical: "in the Behavior Library", friendly: "in the Behavior Library" },
} as const satisfies Record<string, Term>;

export type TermId = keyof typeof TERMS;

export function normalizeWording(value: unknown): Wording {
  return value === "friendly" || value === "technical" ? value : DEFAULT_WORDING;
}

/** Values for a term's `{placeholders}`. */
export type TermValues = Readonly<Record<string, string | number>>;

/** A term in the given voice, its `{placeholders}` filled from `values`. */
export function termFor(id: TermId, wording: Wording, values?: TermValues): string {
  const text: string = TERMS[id][wording];
  return values ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole)) : text;
}

const wordingSetting = createSetting(SETTING_KEYS.wording, normalizeWording);
/** A pill's choice while this workbench is open; null: the saved default. */
const sessionWording = createWorkbenchStore<Wording | null>(null);

/** The voice screens speak in: a pill's choice, else the saved default. */
export function getWording(): Wording {
  return sessionWording.get() ?? wordingSetting.get();
}

/** The default saved in Settings. */
export function getSavedWording(): Wording {
  return wordingSetting.get();
}

export function subscribeWording(listener: () => void): () => void {
  const saved = wordingSetting.subscribe(listener);
  const session = sessionWording.subscribe(listener);
  return () => {
    saved();
    session();
  };
}

/** Saves the default (Settings), which ends a pill's choice. */
export function setWording(wording: Wording): void {
  sessionWording.set(null);
  wordingSetting.set(wording);
}

/** A pill's choice: every screen follows it until the workbench ends or a default is saved. */
export function setSessionWording(wording: Wording): void {
  sessionWording.set(wording === wordingSetting.get() ? null : wording);
}

export function useWording(): Wording {
  return useSyncExternalStore(subscribeWording, getWording, getWording);
}

export function useSavedWording(): Wording {
  return useSyncExternalStore(subscribeWording, getSavedWording, getSavedWording);
}

/** The lookup screens use: `const term = useTerms(); term("mode.keymap")`,
 *  or with values: `term("lighting.setupsInFlows", { board: name })`. */
export function useTerms(): (id: TermId, values?: TermValues) => string {
  const wording = useWording();
  return (id, values) => termFor(id, wording, values);
}

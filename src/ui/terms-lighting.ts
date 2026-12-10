// The lighting words, in both voices (ADR 0006, 0068): the RGB tabs of Layout
// properties, the scene-cell budget, try-out lights and RGB Studio. Part of
// the one table in ./terms.ts, kept apart so each file stays short.

import type { Term } from "./terms";

export const LIGHTING_TERMS = {
  // The Status lights tab, on a board whose status setups are Flows (ADR 0035). {board} is its name.
  "lighting.setupsInFlows": {
    technical: "{board} status setups in Flows",
    friendly: "Status lights for your {board}, in Flows",
  },
  // The scene-cell budget (Layer lights, RGB Studio): every layer's per-key lights share one table.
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
  // Paste style in the key menu: only the copied keys' lights, not what they do.
  "clip.pasteStyleOne": { technical: "Paste style (scene cell)", friendly: "Paste its light only" },
  "clip.pasteStyleMany": { technical: "Paste style of {count} keys (scene cells)", friendly: "Paste the lights of {count} keys only" },
  "clip.styleNoLights": { technical: "Copied without scene cells", friendly: "Copied without their lights" },
  "clip.pastedStyleOne": {
    technical: "Pasted the scene cell on {layer}; the binding is unchanged.",
    friendly: "Pasted the key's light on {layer}; what it does is unchanged.",
  },
  "clip.pastedStyleMany": {
    technical: "Pasted {count} scene cells on {layer}; the bindings are unchanged.",
    friendly: "Pasted the lights of {count} keys on {layer}; what they do is unchanged.",
  },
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
  // Layout properties' Layer lights tab (ADR 0068): each layer's own key lights.
  "rgb.layersHelp": {
    technical: "Each layer's scene cells: clear them, copy them to another layer, or paint them on the keys.",
    friendly: "The lights each layer gives its keys: clear them, copy them to another layer, or paint them on the keys.",
  },
  "rgb.eachLayer": { technical: "Scenes per layer", friendly: "Each layer" },
  "rgb.layerCount": { technical: "{count} scene cells", friendly: "{count} keys lit" },
  "rgb.layerNone": { technical: "No scene cells", friendly: "No lights" },
  "rgb.editOnKeys": { technical: "Edit on the keys", friendly: "Edit on the keys" },
  "rgb.copyTo": { technical: "Copy to…", friendly: "Copy to…" },
  "rgb.copyToHeading": { technical: "Copy {layer}'s scene cells to", friendly: "Copy {layer}'s lights to" },
  "rgb.clearLayerAsk": { technical: "Clear {layer}'s scene cells?", friendly: "Clear {layer}'s lights?" },
  "rgb.clearLayerBody": {
    technical: "{count} scene cells go; rules stay. Undo brings them back.",
    friendly: "{count} keys lose their light; status lights stay. Undo brings them back.",
  },
  "rgb.copyAsk": { technical: "Replace {to}'s scene cells?", friendly: "Replace {to}'s lights?" },
  "rgb.copyBody": {
    technical: "{to}'s {count} scene cells are replaced by {from}'s; its rules stay. Undo brings them back.",
    friendly: "The {count} lit keys on {to} get {from}'s lights instead; status lights stay. Undo brings them back.",
  },
  "rgb.copied": { technical: "{from}'s scene cells copied to {to} {where}", friendly: "{from}'s lights copied to {to} {where}" },
  "rgb.layerSettings": { technical: "Scene settings", friendly: "How layers light" },
  "rgb.open": { technical: "Open {tab}", friendly: "Open {tab}" },
  // Layout properties' Status lights tab (ADR 0068): the rules, the status setups in Flows, what the firmware lights on its own.
  "rgb.statusHelp": {
    technical: "Conditional rules: lights that follow a lock, the battery, a connection or a layer. Compiled rules are read-only.",
    friendly: "Lights that show a lock, the battery, a connection or a layer. Built-in ones can't be changed here.",
  },
  "rgb.statusRules": { technical: "Conditional rules", friendly: "Your status lights" },
  "rgb.statusRulesLine": {
    technical: "Stored on the keyboard · {rules}/{capacity} rules · applied top to bottom, later rules win shared keys and override the compiled rules.",
    friendly: "{rules} of {capacity}, saved on the keyboard. Lower in the list wins a key two of them share, and wins over the built-in ones.",
  },
  "rgb.builtIn": { technical: "Compiled rules", friendly: "Built-in lights" },
  "rgb.builtInLine": {
    technical: "Read-only from keyboard.toml · {total} cells · {active} active in this preview",
    friendly: "Built into the keyboard's firmware, so they can't be changed here: {total} key lights, {active} showing now.",
  },
  "rgb.builtInGroups": { technical: "Show {count} rule groups", friendly: "Show the {count} kinds" },
  // Layout properties' RGB Effects tab (ADR 0068): the effects across the keyboard and the background under them.
  "rgb.effects": { technical: "RGB Effects", friendly: "Effects" },
  "rgb.effectsHelp": {
    technical: "The firmware's effects across the whole keyboard, and the background under every key's light.",
    friendly: "Effects that run across the whole keyboard, and the colour under every key's light.",
  },
  "rgb.overlay": { technical: "Overlay effect", friendly: "Effect on top" },
  "rgb.studioRuns": {
    technical: "Custom runs the effect program RGB Studio loaded ({bytes} bytes).",
    friendly: "The effect from RGB Studio is running on the keyboard.",
  },
  "rgb.studioWaits": {
    technical: "Custom will run the effect program RGB Studio put in the draft ({bytes} bytes): press Send.",
    friendly: "The effect from RGB Studio runs once you press Send.",
  },
  "rgb.openStudio": { technical: "Show in RGB Studio", friendly: "Show in RGB Studio" },
  // The same names elsewhere (ADR 0068): the key editor's tab, the sun menu, Review & send and Undo.
  "rgb.keyLight": { technical: "Key lighting", friendly: "Key light" },
  "rgb.keyLightMore": { technical: "and {count} more for Key lighting", friendly: "and {count} more for Key light" },
  "rgb.controls": { technical: "RGB settings", friendly: "Lights and effects" },
  "rgb.layersOn": { technical: "Layer scenes on {layer}", friendly: "Layer lights on {layer}" },
  // "Why is this key lit?" in the Key lighting tab (ADR 0068): what lights the selected key, top first.
  "rgb.why": { technical: "Light sources on this LED", friendly: "Why is this key lit?" },
  "rgb.whyHelp": {
    technical: "Top first; each covers those below. Rules light only while their conditions hold.",
    friendly: "The top one shows and covers those below. Status lights show only while what they show is on.",
  },
  "rgb.whyNone": { technical: "No source lights this LED.", friendly: "Nothing lights this key: it stays dark." },
  "rgb.keyStatusLine": { technical: "{count} rules on this LED", friendly: "Shows the keyboard's state when it applies" },
  "rgb.builtInStatus": { technical: "Compiled rules", friendly: "Built-in status lights" },
  "rgb.builtInLayer": { technical: "Compiled scene", friendly: "Built-in light" },
  "rgb.keyLayerLine": { technical: "On {layer}", friendly: "On {layer}" },
  "rgb.keyBuiltInLine": { technical: "On {layer}, read-only", friendly: "On {layer}, always there" },
  "rgb.keyTryOutLine": { technical: "Until a restart", friendly: "Until the keyboard restarts" },
  "rgb.everyKey": { technical: "Turns it off on every key", friendly: "Turns it off for every key" },
  "rgb.keyCleared": { technical: "{what} removed from this key {where}", friendly: "{what} removed from this key {where}" },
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
  // After Put (todo 65): what changed, consequence first; {replaced} is "" or studio.putReplaced.
  "studio.put": {
    technical: "Put {count} scene cells on {layer}{replaced}: {effect} is on the keyboard",
    friendly: "Put {count} lights on {layer}{replaced}: {effect} is on the keyboard",
  },
  "studio.putDraft": {
    technical: "Put {count} scene cells on {layer}{replaced} in the draft: press Send",
    friendly: "Put {count} lights on {layer}{replaced} in the draft: press Send",
  },
  "studio.putReplaced": { technical: ", in place of its {count}", friendly: ", in place of its {count}" },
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
  // Key lighting tab & sun menu (ui/keymap/LayerLighting.tsx, KeyLightFields.tsx, LightsButton.tsx, EffectEditor.tsx).
  "keyLight.off": { technical: "Off", friendly: "Off" },
  "keyLight.offDesc": { technical: "The LED stays dark.", friendly: "This key stays unlit." },
  "keyLight.color": { technical: "Color", friendly: "Color" },
  "keyLight.colorDesc": { technical: "One color on this LED.", friendly: "One color you pick." },
  "keyLight.below": { technical: "Layer below", friendly: "Layer below" },
  "keyLight.belowDesc": { technical: "Falls through to the scene cell below.", friendly: "Shows what the layer below lights." },
  "keyLight.status": { technical: "Status light", friendly: "Status light" },
  "keyLight.statusDesc": {
    technical: "Conditional rule for a lock, battery, connection or lights state.",
    friendly: "Shows a lock, the battery, the connection or the lights' own state.",
  },
  "keyLight.shows": { technical: "Shows", friendly: "Shows" },
  "keyLight.showsEffects": { technical: "RGB effects", friendly: "Effects on / off" },
  "keyLight.showsPolicy": { technical: "Lighting policy", friendly: "When lights stay on" },
  "keyLight.clearLayer": { technical: "Clear {layer}'s lights…", friendly: "Clear {layer}'s lights…" },
  "lightTiming.period": { technical: "Period", friendly: "Cycle length" },
  "lightTiming.duty": { technical: "Duty", friendly: "Time lit" },
  "lightTiming.step": { technical: "Step", friendly: "Fade step" },
  "lightTiming.phase": { technical: "Phase", friendly: "Start offset" },
  // Generic Off state (homonym of keyLight.off for switches and selectors).
  "state.off": { technical: "Off", friendly: "Off" },
  // Sun menu, Layer lights, RGB Effects & Background (ui/properties/, ui/lighting/, ui/keymap/LightsButton.tsx).
  "rgb.lights": { technical: "Lights", friendly: "Lights" },
  "rgb.showLights": { technical: "Show lights", friendly: "Show lights" },
  "rgb.hideLights": { technical: "Hide lights", friendly: "Hide lights" },
  "rgb.clearEllipsis": { technical: "Clear…", friendly: "Clear…" },
  "rgb.clearLightsConfirm": { technical: "Clear lights", friendly: "Clear lights" },
  "rgb.layerPolicy": { technical: "When several layers are on", friendly: "When several layers are on" },
  "rgb.policyTop": { technical: "Top layer only", friendly: "Top layer only" },
  "rgb.policyTopHint": { technical: "Only the topmost active layer lights", friendly: "Only the top active layer lights" },
  "rgb.policyStack": { technical: "Every active layer", friendly: "Every active layer" },
  "rgb.policyStackHint": { technical: "Every active layer lights, the top one wins", friendly: "Every active layer lights, the top one wins" },
  "rgb.wakeLayers": { technical: "Wake the lights while they are off", friendly: "Wake the lights while they are off" },
  "rgb.effect": { technical: "Effect", friendly: "Effect" },
  "rgb.background": { technical: "Background", friendly: "Background" },
  "rgb.palette": { technical: "Palette", friendly: "Color palette" },
  "rgb.bgValue": { technical: "Value", friendly: "Brightness" },
  "rgb.brightness": { technical: "Brightness", friendly: "Brightness" },
  // Status lights / conditional rules (ui/lighting/ConditionalRulesPanel.tsx, rules/*, StatusSetupsInFlows.tsx).
  "lighting.statusSetups": { technical: "Status setups", friendly: "Ready-made status lights" },
  "rules.add": { technical: "Add rule", friendly: "Add status light" },
  "rules.number": { technical: "Rule {number}", friendly: "Status light {number}" },
  "rules.condLayer": { technical: "Layer condition", friendly: "When a layer is on" },
  "rules.condOutputMode": { technical: "Output-mode condition", friendly: "Lighting policy" },
  "rules.condBattery": { technical: "Battery condition", friendly: "Battery level" },
  "rules.node": { technical: "Node", friendly: "Half" },
  "rules.nodeCentral": { technical: "0 · central", friendly: "Main half" },
  "rules.nodePeripheral": { technical: "{node} · peripheral", friendly: "Half {node}" },
  "rules.bleState": { technical: "BLE state", friendly: "Bluetooth state" },
  "rules.bondedSlot": { technical: "Bonded slot", friendly: "Paired computer" },
  "rules.condEffects": { technical: "Effects state", friendly: "While effects are on" },
  "rules.condOtherLayers": { technical: "Other layers", friendly: "Other layers" },
  "rules.condLocks": { technical: "Lock indicators", friendly: "Caps / Num / Scroll Lock" },
  "rules.condMaintenance": { technical: "Maintenance state", friendly: "Physical-presence lock" },
  "rules.condSplit": { technical: "Split transport", friendly: "How the halves connect" },
  "rules.moveTitle": { technical: "Move rules between layers", friendly: "Move status lights to another layer" },
  "rules.moveOne": { technical: "Move 1 rule to {layer}", friendly: "Move 1 status light to {layer}" },
  "rules.moveMany": { technical: "Move {count} rules to {layer}", friendly: "Move {count} status lights to {layer}" },
} as const satisfies Record<string, Term>;

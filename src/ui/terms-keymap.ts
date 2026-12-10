// The keymap, side panel, combos, transforms and Review & send words, in both
// voices (ADR 0006, 0040). Part of the one table in ./terms.ts, kept apart so
// each file stays short.

import type { Term } from "./terms";

export const KEYMAP_TERMS = {
  // Side panel & top bar drawer (ui/sidepanel/, ui/TopBar.tsx)
  "layers.heading": { technical: "Layers", friendly: "Layers" },
  "sidepanel.title": { technical: "Layers and combos", friendly: "Layers and combos" },

  // Combos: side panel cards/list (ui/sidepanel/) and Combos tab (ui/advanced/CombosTab.tsx)
  "combo.edit": { technical: "Edit on the keyboard", friendly: "Edit on the keyboard" },
  "combo.name": { technical: "Combo name", friendly: "Combo name" },
  "combo.deleted": { technical: "Combo {name} deleted", friendly: "Combo {name} deleted" },
  "combo.create": { technical: "Create combo", friendly: "Create combo" },
  "combo.add": { technical: "Add combo", friendly: "Add combo" },
  "combo.allFull": { technical: "All slots in use", friendly: "No free combos left" },
  "combo.allLayers": { technical: "All Layers", friendly: "Any layer" },
  "combo.everyLayer": { technical: "Every layer", friendly: "Every layer" },
  "combo.empty": {
    technical: "No combos yet. A combo fires an action when several keys are pressed together.",
    friendly: "No combos yet. A combo does something when several keys are pressed together.",
  },
  "combo.used": { technical: "{used} of {capacity} used", friendly: "{used} of {capacity} used" },
  "combo.slotsUsed": { technical: "{used} / {capacity} slots", friendly: "{used} of {capacity} used" },
  "combo.noOutput": { technical: "No action", friendly: "Does nothing yet" },
  "combo.needsKey": { technical: "Needs another key", friendly: "Needs another key" },
  "combo.duplicateKeys": { technical: "Duplicate keys", friendly: "Same keys as another combo" },
  "combo.keyCount": { technical: "{count} keys", friendly: "{count} keys" },
  "combo.triggers": { technical: "Trigger keys", friendly: "Keys to press together" },
  "combo.matchActions": { technical: "Match actions", friendly: "By what keys type" },
  "combo.matchPositions": { technical: "Match positions", friendly: "By key position" },
  "combo.window": { technical: "Chord window", friendly: "Press within" },
  "combo.output": { technical: "Output", friendly: "Sends" },
  "combo.save": { technical: "Save combo", friendly: "Save combo" },
  "combo.minTriggers": { technical: "A combo needs at least two trigger keys.", friendly: "A combo needs at least two keys." },
  "combo.selectPrompt": {
    technical: "Select a combo — or add one — to capture its trigger keys on the board.",
    friendly: "Pick a combo — or add one — to choose its keys on the keyboard.",
  },
  "combo.capturePrompt": {
    technical: "Click keys to add them to the chord",
    friendly: "Click keys to press together",
  },
  "combo.captureLayer": {
    technical: "capturing from layer {layer}",
    friendly: "using keys from {name}",
  },

  // Keymap quick menu & hover card (ui/keymap/KeymapCenter.tsx, KeyHoverCard.tsx)
  "keyMenu.details": { technical: "Show details…", friendly: "Show details…" },
  "keyMenu.transparent": { technical: "Same as layer below", friendly: "Same as layer below" },
  "keyMenu.clear": { technical: "Clear key", friendly: "Clear key" },
  "keyHover.comboOne": { technical: "In 1 combo", friendly: "In 1 combo" },
  "keyHover.comboMany": { technical: "In {count} combos", friendly: "In {count} combos" },

  // Transforms / Quick changes (ui/advanced/TransformsTab.tsx)
  "transform.osSwap.title": { technical: "Swap Ctrl ↔ GUI", friendly: "Swap Ctrl and Command / Win" },
  "transform.osSwap.desc": {
    technical:
      "Converts a PC-style keymap to its macOS counterpart (and back — the swap is its own inverse). Rewrites every binding that names Ctrl or GUI: keys on all layers, combos, morse slots, forks, and macro steps. One step to undo.",
    friendly:
      "Switches a PC layout to macOS shortcuts (and back — running it again swaps back). Updates every key, combo, tap pattern, conditional key, and macro that uses Ctrl or Command / Win. One step to undo.",
  },
  "transform.osSwap.run": { technical: "Swap everywhere", friendly: "Swap shortcuts" },
  "transform.breakdown": {
    technical: "{keys} key {keyWord}, {tables} combo/morse/fork/macro {tableWord}",
    friendly: "{keys} {keyWord}, {tables} combo, tap pattern, conditional key or macro {tableWord}",
  },
  "transform.failed": { technical: "Transform failed: {message}", friendly: "Quick change failed: {message}" },

  // Review & send (ui/draft/ReviewWindow.tsx)
  "review.atOnce": {
    technical: "The Device screen's Bluetooth, auto-switch and split latency write at once; the rest waits for Send.",
    friendly: "The Keyboard screen's Bluetooth and split settings save at once; the rest waits for Send.",
  },
  "review.keysOn": { technical: "Keys on {layer}", friendly: "Keys on {layer}" },
  "review.encodersOn": { technical: "Encoders on {layer}", friendly: "Knobs on {layer}" },
  "review.encoderOne": { technical: "1 encoder", friendly: "1 knob" },
  "review.encoderMany": { technical: "{count} encoders", friendly: "{count} knobs" },
  "review.morseOne": { technical: "1 entry", friendly: "1 tap pattern" },
  "review.morseMany": { technical: "{count} entries", friendly: "{count} tap patterns" },
  "review.forkOne": { technical: "1 fork", friendly: "1 conditional key" },
  "review.forkMany": { technical: "{count} forks", friendly: "{count} conditional keys" },
  "review.layerNames": { technical: "Layer names and order", friendly: "Layer names and order" },
  "review.layersChanged": { technical: "Layers: {parts}", friendly: "Layers: {parts}" },
  "review.profiles": { technical: "Tap-hold profiles", friendly: "Tap timing" },
  "review.pointing": { technical: "Pointing", friendly: "Pointing" },
  "review.settings": { technical: "Keyboard settings", friendly: "Keyboard settings" },
} as const satisfies Record<string, Term>;

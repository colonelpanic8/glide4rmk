// Words for Check my layout (todo 31), in both voices (src/ui/terms.ts).
// Spread into TERMS so every screen and check message follows Friendly | RMK.

export const CHECK_TERMS = {
  "check.title": { technical: "Check my layout", friendly: "Check my layout" },
  "check.buttonLabel": { technical: "Check layout", friendly: "Check layout" },
  "check.allGood": {
    technical: "Everything looks good: no problems found.",
    friendly: "Everything looks good: no problems found.",
  },
  "check.allGoodDetail": {
    technical: "Checked layers, keys, combos, and behaviors.",
    friendly: "Checked your layers, keys, combos, and behaviors.",
  },
  "check.cat.broken": { technical: "Broken references", friendly: "Broken links" },
  "check.cat.layers": { technical: "Unreachable layers", friendly: "Layers you can't reach" },
  "check.cat.keys": { technical: "Keys that send nothing", friendly: "Keys that send nothing" },
  "check.cat.combos": { technical: "Combo issues", friendly: "Combo problems" },
  "check.cat.behaviors": { technical: "Unused & inactive behaviors", friendly: "Unused & inactive behaviors" },
  "check.cat.file": { technical: "Saved-file check", friendly: "File check" },
  "check.filterAll": { technical: "All ({count})", friendly: "All ({count})" },
  "check.filterErrors": { technical: "Errors ({count})", friendly: "Broken ({count})" },
  "check.filterWarnings": { technical: "Warnings ({count})", friendly: "Warnings ({count})" },
  "check.filterInfo": { technical: "Cleanup ({count})", friendly: "Cleanup ({count})" },
  "check.noMatchFilter": {
    technical: "No findings in this filter.",
    friendly: "Nothing to show here.",
  },
  "check.goToKey": { technical: "Go to key", friendly: "Show key" },
  "check.goToLayer": { technical: "Go to layer", friendly: "Show layer" },
  "check.goToEncoder": { technical: "Go to encoder", friendly: "Show knob" },
  "check.goToCombo": { technical: "Go to combo", friendly: "Show combo" },
  "check.editBehavior": { technical: "Edit {kind}", friendly: "Edit {kind}" },
  "check.runFileCheck": { technical: "Check file save", friendly: "Check saved file" },
  "check.fileCheckBusy": { technical: "Checking file save…", friendly: "Checking saved file…" },
  "check.fileCheckPassed": {
    technical: "Saved {format} file reads back cleanly.",
    friendly: "Saved {format} file opens back the same.",
  },
  "check.fileCheckFailed": {
    technical: "Could not check file save: {reason}",
    friendly: "Could not check saved file: {reason}",
  },
  "check.brokenRefTitle": {
    technical: "{owner} points at missing {missing}",
    friendly: "{owner} points to a missing {missing}",
  },
  "check.brokenRefExplain": {
    technical: "{missing} does not exist in this layout, so this reference does nothing.",
    friendly: "{missing} does not exist in this layout, so pressing this does nothing.",
  },
  "check.unreachableTitle": {
    technical: "{layer} cannot be reached",
    friendly: "You can't reach {layer}",
  },
  "check.noActivator": {
    technical: "Nothing activates {layer}, so its {keys} cannot be used.",
    friendly: "No key, combo, or tap pattern turns {layer} on, so its {keys} can't be used.",
  },
  "check.unreachableChain": {
    technical: "{layer} is only activated from layers unreachable from {base}.",
    friendly: "{layer} is only turned on from layers you can't reach from {base}.",
  },
  "check.transparentDefaultTitle": {
    technical: "{place} is transparent on {layer}",
    friendly: "{place} falls through on {layer}",
  },
  "check.transparentDefaultExplain": {
    technical: "There is no layer below the default layer ({layer}), so a transparent key sends nothing.",
    friendly: "There is no layer below {layer}, so a fall-through key here sends nothing.",
  },
  "check.emptyMacroTitle": {
    technical: "{place} invokes empty {macro}",
    friendly: "{place} runs empty {macro}",
  },
  "check.emptyMacroExplain": {
    technical: "{macro} has no steps that send a key, so pressing this sends nothing.",
    friendly: "{macro} has no steps that type anything, so pressing this sends nothing.",
  },
  "check.emptyMorseTitle": {
    technical: "{place} points at empty {morse}",
    friendly: "{place} uses empty {morse}",
  },
  "check.emptyMorseExplain": {
    technical: "{morse} has no actions, so pressing this sends nothing.",
    friendly: "{morse} has nothing set for any tap or hold, so pressing this sends nothing.",
  },
  "check.emptyTapHoldTitle": {
    technical: "{place} sends nothing",
    friendly: "{place} sends nothing",
  },
  "check.emptyTapHoldExplain": {
    technical: "Both tap and hold actions on this tap-hold are empty.",
    friendly: "Nothing is set for tapping or holding this key.",
  },
  "check.emptyTapExplain": {
    technical: "This tap binding has no action set.",
    friendly: "Nothing is set for tapping this key.",
  },
  "check.missingProfileTitle": {
    technical: "{place} uses empty {profile}",
    friendly: "{place} uses empty {profile}",
  },
  "check.missingProfileExplain": {
    technical: "{profile} holds no profile, so this key falls back to the default profile.",
    friendly: "{profile} has no timing saved, so this key uses the keyboard default instead.",
  },
  "check.vacantLayerTitle": {
    technical: "{place} activates empty {layer}",
    friendly: "{place} switches to empty {layer}",
  },
  "check.vacantLayerExplain": {
    technical: "{layer} is an unoccupied layer slot with no keys.",
    friendly: "{layer} is an unused layer slot with no keys on it.",
  },
  "check.comboNeedsKeys": {
    technical: "{name} needs at least 2 trigger keys",
    friendly: "{name} needs at least 2 keys",
  },
  "check.comboNeedsKeysExplain": {
    technical: "A combo needs at least two trigger keys before it can fire.",
    friendly: "Pick at least two keys before this combo can work.",
  },
  "check.comboNeedsAction": {
    technical: "{name} has no output action",
    friendly: "{name} sends nothing",
  },
  "check.comboNeedsActionExplain": {
    technical: "Pressing this combo's keys sends nothing until you assign an output.",
    friendly: "Pressing this combo's keys does nothing until you choose what it sends.",
  },
  "check.comboUnboundTitle": {
    technical: "{name} has {count} unbound trigger",
    friendly: "{name} uses keys not on your layout",
  },
  "check.comboUnboundExplain": {
    technical: "Every trigger action must be bound on a layer for this combo to fire.",
    friendly: "Every key in this combo needs to appear somewhere on your layout for it to work.",
  },
  "check.comboUnreachableTitle": {
    technical: "{name} only runs on unreachable {layers}",
    friendly: "{name} only works on {layers}, which you can't reach",
  },
  "check.comboUnreachableExplain": {
    technical: "None of the layers this combo is scoped to can be reached from the default layer.",
    friendly: "None of the layers this combo is limited to can be reached from your starting layer.",
  },
  "check.comboDuplicateTitle": {
    technical: "{combo} uses the same triggers as {twin}",
    friendly: "{combo} uses the same keys as {twin}",
  },
  "check.comboDuplicateExplain": {
    technical: "Both combos match the same triggers on overlapping layers, so {combo} may be shadowed.",
    friendly: "Both combos use the same keys on the same layers, so {combo} may never run.",
  },
  "check.comboEmptyOutputTitle": {
    technical: "{name} triggers an empty behavior",
    friendly: "{name} sends nothing",
  },
  "check.comboEmptyOutputExplain": {
    technical: "This combo's output points at an empty behavior, so firing it sends nothing.",
    friendly: "What this combo sends is empty, so pressing its keys does nothing.",
  },
  "check.unusedBehaviorTitle": {
    technical: "{name} is not used",
    friendly: "{name} is not used",
  },
  "check.unusedByNone": {
    technical: "Nothing in the layout references this {kind}.",
    friendly: "No key, combo, or other behavior uses this {kind}.",
  },
  "check.unusedOnlyByUnused": {
    technical: "Only other unused behaviors reference this {kind}.",
    friendly: "Only other unused behaviors use this {kind}.",
  },
  "check.forkUnboundTitle": {
    technical: "{name} can never fire",
    friendly: "{name} will never run",
  },
  "check.forkUnboundExplain": {
    technical: "Its trigger action is not bound on any layer or combo output.",
    friendly: "The key it watches for is not on any layer or combo.",
  },
  "check.forkEmptyTitle": {
    technical: "{name} sends nothing",
    friendly: "{name} sends nothing",
  },
  "check.forkEmptyExplain": {
    technical: "Both its positive and negative outputs are empty.",
    friendly: "Both what it becomes and what it normally sends are empty.",
  },
  "check.incompleteReadTitle": {
    technical: "Some settings could not be read from the keyboard",
    friendly: "Some settings could not be read from the keyboard",
  },
  "check.incompleteReadExplain": {
    technical: "Saving a layout file is disabled until every surface reads cleanly.",
    friendly: "Saving a layout file is off until everything reads from the keyboard cleanly.",
  },
  "check.savedUnopenableTitle": {
    technical: "Saved {format} file would not open again",
    friendly: "Saved {format} file would not open again",
  },
  "check.savedUnopenableExplain": {
    technical: "GLIDE4RMK could not read this layout back as {format}: {reason}",
    friendly: "GLIDE4RMK could not open this saved {format} file again: {reason}",
  },
  "check.savedDiffersTitle": {
    technical: "Saved {format} file opens as another layout",
    friendly: "Saved {format} file opens as a different layout",
  },
  "check.savedDiffersExplain": {
    technical: "Read back, the saved file differs from what you have now.",
    friendly: "Opening the saved file later would change parts of your layout.",
  },
} as const;

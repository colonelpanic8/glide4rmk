# 0068. RGB in five tabs, led by what is lit

**Status:** Accepted

**History:** Asked by the project owner (todo items 59–63, one PR each). Amends ADR 0016's tabs; ADR 0035, 0050 and 0064 stand.

## Context

A key's light is stacked from five sources, lowest first, each covering the one below (moergo-rmk ba1bca3, RMK 39eeadc, rmk-palettefx 5f9c42d): the background; the effect, with an optional overlay effect over it; the layers' stored lights (160 cells for all layers, at most 64 different lights); try-out lights (the overlay, in memory only); status rules (locks, battery, Bluetooth, layers), with the firmware's compiled ones under the editable ones. A split board's other half takes them from the half the host talks to (ADR 0064).

Nothing says which source is showing. "RGB Lighting" names a Layout properties tab, its Advanced part, the key editor's tab and the old area; the Lights switch is in two tabs; the overlay effect is "Over it"; a layer's lights are cleared only in the key editor, one layer at a time; the rules, the status setups and the firmware's own lights hide under Advanced. Someone who knows nothing about firmware cannot find out why a key is lit, or make it stop.

## Decision

- **Five lighting tabs in Layout properties, in this order**, each holding one source or one job. Every one keeps GLIDE's frame and the existing parts (`BigSwitch`, `Slider`, `Segmented`, `RowMenu`, the Apply bar, `askConfirm`/`showToast`).

  | Tab | Holds | Item |
  |---|---|---|
  | Overview | the one Lights switch and brightness; what is lit, top to bottom, each source with its state and one action that removes it or turns it off; the limits | 59 |
  | Layer lights | every layer with its light count, Clear, Copy, Edit on the keys; the budget, which layers light, wake layers | 60 |
  | Status lights | the condition rules, the status setups in Flows, the firmware's own lights (read-only) | 61 |
  | Effects | the effect, the effect on top (with None), palette, speed, the background; Studio's Run shows here | 62 |
  | RGB Studio | as ADR 0050; after Put it says what changed and links to Layer lights | 65 |

  The sun button opens Overview. RGB Lighting's tab shrinks as its parts move, and goes when the background moves (item 62). The same names are used wherever the lights are named: the sun menu ("RGB Overview…", "RGB Effects…"), the key editor's tab, Review & send's groups, Undo's label and Guard's overwrite question (item 63).

- **The words, in both voices** (`ui/terms.ts`; Friendly short and without firmware terms):

  | Thing | RMK | Friendly |
  |---|---|---|
  | Overview tab | RGB Overview | All lights |
  | Layer lights tab, source | Layer scenes | Layer lights |
  | Status lights tab, source | Lighting rules | Status lights |
  | Effects tab | RGB Effects | Effects |
  | The overlay effect | Overlay effect | Effect on top |
  | Try-out source | Overlay | Tried-out lights |
  | Built into the firmware | Compiled | Built in |
  | The key editor's tab | Key lighting | Key light |
| Review & send, keyboard-wide lighting | RGB settings | Lights and effects |
  | The budget | scene cells | key lights |
  | The pool | scene styles | different lights |

  Background, Effect and RGB Studio are the same in both. A source's line says its state in plain words ("Base and Magic, 74 keys", "Off"), never a count of cells in Friendly.

- **"I want this light gone"**: the sun button → Overview → the source's row → its one action. Layer lights and status lights: *Clear…*, one commit after `askConfirm` (it says how many and that Undo brings them back): `clear_scene_cells` (new: the colours on every layer, or the layers given; status lights stay) and `set_rules` with none. The Layer lights tab clears one layer the same way, and copies one layer's colours to another with `copy_layer_lights` (new; the target's status lights stay), asking first when the target has lights. A source's name in the Overview opens its tab. Try-out lights: *Clear*, at once, outside the draft (as the connection chip's). The effect and the background: *Turn off*, at once, through `io` as their own tabs write them. What is built into the firmware says so and has no action. A toast says what went and where it went (the draft, or the keyboard), consequence first. Item 64 gives the same actions from a selected key, in the Key lighting tab ("Why is this key lit?", `keySources` in `model/lighting/compositor.ts`): its status lights go with `set_rules` without them, its light on the layer with `clear_scene_cells` given that layer and that key (`leds`), its try-out light at once; the effect and the background turn off on every key, as the Overview turns them off (`ui/lighting/useLightActions.ts`). One key's change does not ask first: Undo brings it back, and the message says so by where it went.

- **Every Apply says where it writes** (item 66): "Apply to the keyboard", "Add to the draft" or "Apply to the layout", as the message after it says (`useWhereItGoes`); the lights' Apply bars follow Settings' RGB Apply, the others Draft or Live.
- **Nothing new writes**: every action is an existing `io` path or an operation (ADR 0019); Draft keeps what Draft keeps and RGB Apply decides as before.

## Alternatives

- A lighting screen of its own again: ADR 0016 took it out for good reasons; the window already has the tabs.
- Only reword the tabs: the person still cannot see which source lights a key.

## Consequences

- One place answers "why is it lit" for the whole keyboard (item 64 for one key), and every source can be removed from a screen (item 67 proves it per source on the simulated Glove80 and the Go60).
- RGB Lighting's Advanced empties over items 60 and 61; the tab goes in item 62.
- The pool of 64 different lights is known only from the board's build (`build.sceneEffects` in its profile) until the firmware reports it (todo 56); the Overview leaves the line out on boards whose build does not say.

## Kept true by

`src/ui/properties/OverviewSection.test.tsx`, `src/ui/properties/OverviewSection.click.test.tsx`, `src/ui/properties/LayerLightsSection.click.test.tsx`, `src/ui/properties/StatusLightsSection.click.test.tsx`, `src/ui/properties/EffectsSection.click.test.tsx`, `src/ui/keymap/WhyLit.click.test.tsx`, `src/ui/every-light-removed.click.test.tsx`, `src/operations/lighting.test.ts`

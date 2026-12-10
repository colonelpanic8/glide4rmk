# RGB Overview

## Purpose

The first lighting tab of Layout properties (ADR 0068): the keyboard's one Lights switch and brightness, what lights the keys from the top source down, each with its state and one action that removes it or turns it off, and what the keyboard holds. The sun button's "RGB settings…" opens it.

## Diagram

```
+------------------------------------------------+
| [ Lights                        On     (o) ]   |
| Brightness  -------o----  180                  |
| WHAT'S LIT                                     |
| Status lights ›    On 4 keys          [Clear…] |
| Tried-out lights   None                        |
| Layer lights ›     On Base (30)       [Clear…] |
| Effect ›           Rainbow, Sparkle on top [Turn off] |
| Background › ●     Solid              [Turn off] |
| WHAT THE KEYBOARD HOLDS                        |
| 30 of 160 key lights, all layers together      |
| 2 of 64 different lights                       |
| Other half has these lights                    |
+------------------------------------------------+
```

## Parts

| Part | Files |
|---|---|
| The tab | `src/ui/properties/OverviewSection.tsx` |
| Lights and brightness (staged; Apply says where: `src/ui/draft/useApplyLabel.ts`) | `src/ui/lighting/LightsPanel.tsx` |
| Where a change went, for its message | `src/ui/lighting/whereItGoes.ts` |
| Turning the effect and the background off (shared with "Why is this key lit?") | `src/ui/lighting/useLightActions.ts` |
| Counting keys and different lights (pure) | `src/model/lighting/sources.ts`, `src/model/lighting/scene-budget.ts` |
| Clearing every layer's colours | operation `clear_scene_cells` (`src/operations/lighting.ts`) |

## States

- **Each source, top first**, listed only where the keyboard has it: status lights (`lighting.rules`, or rules compiled into the firmware), tried-out lights (`lighting.overlay`, a keyboard only), layer lights (`lighting.scenes`, or compiled scenes), the effect (`lighting.extension`), the background (`lighting.state`). One with nothing to show says "None" or "Off" and has no button.
- **Built into the firmware**: a second line under status or layer lights, "{N} built in, always there" (RMK: "{N} compiled, read-only"); never removable here.
- **Actions**: Clear… on status lights (`set_rules` with none) and layer lights (`clear_scene_cells`) asks first ("Undo brings them back"); Clear on tried-out lights clears the overlay at once; Turn off on the effect (value 0, the effect on top kept) and the background goes through `io` as their own tabs write them.
- **A source's tab**: the name of a source that has a tab of its own (Layer lights, Status lights; the effect and the background open RGB Effects) opens it.
- **Limits**: the budget line, the different lights where the firmware reports its style pool (`lighting.scenes` capability's `styles`, from `GetLightingSceneStyleStatus`; red when over), and the other half where the keyboard has said (ADR 0064).
- **Not offered** on a keyboard without lights.

## Messages

- "{what} cleared {where}", "{what} turned off {where}", where {where} is "on the keyboard", "in the draft: press Send" or "in the layout". The lights, brightness, background and effect go to the keyboard at once while RGB Apply is on.
- Refused: "Nothing changed: {why}".

## Tests

`src/ui/properties/OverviewSection.test.tsx` (both voices), `src/ui/properties/OverviewSection.click.test.tsx` (each source removed, on the simulated Glove80 and the Go60), `src/model/lighting/sources.test.ts`, `src/operations/lighting.test.ts`. That every source can also be removed from its own tab, on the Glove80 and the Go60: `src/ui/every-light-removed.click.test.tsx`.

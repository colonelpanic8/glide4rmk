# Layer lights

## Purpose

The second lighting tab of Layout properties (ADR 0068): every layer's own key lights, with what can be done to them one layer at a time (clear, copy to another layer, edit on the keys), the budget all layers share, and how layers light up. The Overview's "Layer lights" row opens it from its name.

## Diagram

```
+--------------------------------------------------------------+
| EACH LAYER                                                   |
| 30 of 160 key lights, all layers together: Lower (30)        |
| Base      No lights                     [Edit on the keys]   |
| Lower     30 keys lit   [Edit on the keys] [Copy to…] [Clear…] |
| Magic     No lights                     [Edit on the keys]   |
| HOW LAYERS LIGHT                                             |
| When several layers are on  [Top layer only|Every active]    |
| Wake the lights while they are off  [Base] [Lower] [Magic]   |
+--------------------------------------------------------------+
```

## Parts

| Part | Files |
|---|---|
| The tab | `src/ui/properties/LayerLightsSection.tsx` |
| How layers light, wake layers, lights kept in this browser | `src/ui/properties/LayerLightingSettings.tsx` |
| The budget line | `src/ui/lighting/SceneBudgetLine.tsx`, `src/model/lighting/scene-budget.ts` |
| Where a change went, for its message | `src/ui/lighting/whereItGoes.ts` |
| Clearing a layer, copying one | operations `clear_scene_cells` (with `layers`) and `copy_layer_lights` (`src/operations/lighting.ts`) |

## States

- **Each layer**, in order, with "{N} keys lit" (RMK: "{N} scene cells") or "No lights", and "{N} built in, always there" where the firmware has scenes of its own on it.
- **Actions**: Edit on the keys on every layer: the window closes and the Keymap shows that layer. Copy to… and Clear… only on a layer with lights. Copy to… lists the other layers; onto a layer that has lights it asks first ("Undo brings them back"). Clear… always asks. Status lights stay in both: they are the Status lights' to remove.
- **Over the budget**: the line turns red and names either the layers to clear (cells over) or to reuse colours/effects (distinct styles over, when the firmware reports its style pool).
- **Not offered** on a keyboard without `lighting.scenes`.

## Messages

- "{layer} cleared {where}", "{from}'s lights copied to {to} {where}" (RMK: "scene cells"), where {where} is "on the keyboard", "in the draft: press Send" or "in the layout".
- Refused (no room, say): "Nothing changed: {why}".

## Tests

`src/ui/properties/LayerLightsSection.test.tsx` (both voices), `src/ui/properties/LayerLightsSection.click.test.tsx` (clear, copy and Edit on the keys on the simulated Glove80 and the Go60, clear in the plain Glove80 file), `src/operations/lighting.test.ts`.

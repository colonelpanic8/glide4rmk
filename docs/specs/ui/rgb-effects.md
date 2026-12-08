# RGB Effects

## Purpose

The fourth lighting tab of Layout properties (ADR 0016, 0068): the firmware's effects across the whole keyboard, and the background under every key's light. The Overview's Effect and Background rows open it from their names; RGB Studio's Run shows its result here.

## Diagram

```
+--------------------------------------------------------------+
| [ Effects                       Custom             (o) ]     |
| Effect   [Gradient] [Flow] … [(•) Custom]                    |
| | The effect from RGB Studio is running.  Show in RGB Studio → |
| Effect on top   [(•) None] [Gradient] …                      |
| Palette  [Afterburn ▾]   Bright ----o----   Speed ----o----   |
| <the picked effects' own settings>                 [Defaults] |
| ------------------------------------------------------------ |
| Background ●                                         [x]     |
| [Solid|Breathe]  Hue  Saturation  Value  (Speed)             |
+--------------------------------------------------------------+
```

## Parts

| Part | Files |
|---|---|
| The tab | `src/ui/properties/EffectsSection.tsx` |
| The effects, staged and applied in one go | `src/ui/properties/useEffectsDraft.ts`, `src/ui/properties/EffectGallery.tsx` |
| The background, staged and applied on its own | `src/ui/lighting/BackgroundPanel.tsx` |
| What RGB Studio's Run left running | the effect named Custom (`PROGRAM_EFFECT`, `src/model/lighting/program-format.ts`) with a program in what you want |

## States

- **Effects** where the firmware has them (`lighting.extension`): the switch (value 0 is off), the effect, the effect on top with None where the firmware has a second slot, palette, brightness, speed, each picked effect's settings. Greyed out while off.
- **The Studio line** while the effect is Custom and a program is loaded: it runs (Live, or sent), or waits for Send (in the draft). "Show in RGB Studio →" opens that tab.
- **Background** where the keyboard has `lighting.state`: alone on a keyboard without effects (the simulated Ortho 60).
- **Not offered** on a keyboard without lights (the plain 36).

## Messages

- The Studio line: RMK "Custom runs the effect program RGB Studio loaded ({N} bytes)." / "Custom will run the effect program RGB Studio put in the draft ({N} bytes): press Send."; Friendly "The effect from RGB Studio is running on the keyboard." / "The effect from RGB Studio runs once you press Send."
- The effect on top: RMK "Overlay effect", Friendly "Effect on top".

## Tests

`src/ui/properties/EffectsSection.test.tsx` (both voices; the background alone on the Ortho 60, nothing on the plain 36), `src/ui/properties/EffectsSection.click.test.tsx` (the Studio line after Run in Live and Draft, Studio opened from it; the background applied from the tab).

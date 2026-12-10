# RGB Studio

## Purpose

Puts an effect from [RGB Studio](https://moosylog.github.io/rgb_studio/) on the keyboard (ADR 0050): run as it is, compiled to the firmware's effect program, where the keyboard has a Custom effect that runs one; or fitted to one layer's stored key lights (scene cells), moving or still. A tab of Layout properties.

## Diagram

```
+--------------------------------------------+
| Sweep               Open RGB Studio  Start over |
| [ effect code ......................... ]  |
| speed  ----o----  0.5                      |
| [ On the keyboard | In Studio ]            |
| [ the board, lit by the effect ]           |
|--------------------------------------------|
| [ Effect program | Breathe cells | Solid cells ] |
| Loop  [3.00] s · found in the effect       |
| [Lower ▾] [Put on Lower]  80 scene cells · 78% like the effect |
| 80 of 160 scene cells with this, all layers: Lower (80) |
| Replaces Lower's scene cells and status lights. ... |
+--------------------------------------------+
```

## Parts

| Part | Files |
|---|---|
| The tab: code, settings, preview | `src/ui/properties/StudioSection.tsx`, `src/ui/lighting/StudioBoard.tsx` |
| Its working state: drawing, the loop, the lights a layer would get, the program | `src/ui/properties/useStudio.ts`, `src/ui/lighting/studioRunner.ts`, `studio.worker.ts` |
| Run on the keyboard, Put on a layer | `src/ui/properties/StudioOutput.tsx`; operations `run_effect_program`, `set_layer_lights` |
| The scene-cell budget line (also in Layer lights) | `src/ui/lighting/SceneBudgetLine.tsx`, `src/model/lighting/scene-budget.ts` |
| Reading, fitting, compiling (pure) | `src/model/lighting/studio.ts`, `program-*.ts` |

## States

- **Run on the keyboard** first, where the keyboard has `lighting.program` and an effect named Custom; otherwise **Breathe cells** (each key breathing) or **Solid cells** (one moment).
- **No Custom effect** (the firmware lists none, or runs no programs): a note where Run would be, "This firmware has {N} effects; Custom needs a build with it. Until then the effect goes on a layer's scene cells, drawn over the running effect.", with **Turn the effect off** while the effect is on ("With the effect off, the stored scene cells show alone."). It sets the effect's value to 0 through `io.setExtensionState`, the effect on top kept: Draft "Added to the draft, press Send: the effect goes off and the scene cells show alone", Live "The effect is off: the scene cells show alone".
- **Not offered** on a keyboard without layer lights or programs (the tab is not listed).

## Actions and messages

- Run: Live "{effect} runs as the Custom effect"; Draft "{effect} waits in the draft: Send loads it and selects Custom". RGB Effects then says the effect from RGB Studio runs, or waits for Send, with a link back here.
- Put on {layer}: Draft "Put {count} scene cells on {layer}, in place of its {N} in the draft: press Send"; Live "Put {count} scene cells on {layer}, in place of its {N}: {effect} is on the keyboard" (", in place of its {N}" only where the layer had lights). Friendly voice: "lights" for "scene cells". The same line stays under Put until the next Put, with "Layer scenes →" (Friendly "Layer lights →") opening that tab.
- The budget: "{used} of {capacity} scene cells with this, all layers: Base (80), Lower (36) · {styles} of {styleCap} scene styles", the capacities from the `lighting.scenes` capability (`slots` and, when firmware reports `GetLightingSceneStyleStatus`, `styles`), counted over what you want with the effect in place of the layer's lights, one cell per key and layer as the firmware keeps them. Over either limit, the line turns red; Put is greyed out when it would add cells beyond `slots` or distinct lights beyond `styles` (`needsRoom`, the operations' rule: a change that frees cells/styles always passes, so a layout over the limit, such as a file, can be brought under it). The line leads with the consequence, in the screen's voice (`ui/lighting/budget-words.ts`, terms `lighting.budgetOver`/`budgetOverWith` for cells and `lighting.budgetStylesOver`/`budgetStylesOverWith` for distinct lights): e.g. "This doesn't fit: 80 of 64 scene styles with this, all layers. Reuse colours or effects across keys, or clear a layer's lights, to free 16." (Friendly: "different lights", "all layers together"), and Put's reason is the same. The operation's own refusal names whichever limit was exceeded (or both).
- A refused Put or Run shows the operation's reason as a danger toast; Guard speaks for itself.

## Reporting to the firmware team

Device → Session diagnostics → **Lighting report**: one line to paste, "GLIDE4RMK lighting: board Glove80 (glove80); transport webhid; firmware "…"; RMK …; Rynk …; effects 12, Custom no, programs no; scene cells 120 stored of 160, 204 wanted; left half 40 LEDs, 60 stored cells; right half 40 LEDs, 60 stored cells; firmware version from the central half only", with **Copy lighting report**. The halves come from which half the keyboard puts each LED on; the firmware build is only what the central half reports. Built by `src/workbench/lighting-report.ts` (tested in `lighting-report.test.ts`, shown by `src/ui/device/DiagnosticsCard.tsx`).

## What adapts

The ways onto the keyboard follow capabilities: `lighting.program` with a Custom effect for Run, `lighting.scenes` for Put.

## Tests

`src/ui/properties/StudioSection.test.tsx` (both voices), `StudioSection.click.test.tsx` (Run and Put in Draft and Live on the simulated Glove80 and the Go60 file, what Put changed and its link to Layer lights; the budget, and Put refused over it; firmware without Custom said so, and the effect turned off in Draft and Live, on the Glove80 and a simulated Go60; not offered on the plain 36 or a file without lighting); `src/model/lighting/studio.test.ts`, `scene-budget.test.ts`; `src/ui/properties/LayerLightsSection.test.tsx` (the budget in Layer lights); `src/ui/properties/EffectsSection.test.tsx` (what Run left running, in RGB Effects).

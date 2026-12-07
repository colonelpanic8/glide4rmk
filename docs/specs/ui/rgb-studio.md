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
| Replaces Lower's scene cells and status lights. ... |
+--------------------------------------------+
```

## Parts

| Part | Files |
|---|---|
| The tab: code, settings, preview | `src/ui/properties/StudioSection.tsx`, `src/ui/lighting/StudioBoard.tsx` |
| Its working state: drawing, the loop, the lights a layer would get, the program | `src/ui/properties/useStudio.ts`, `src/ui/lighting/studioRunner.ts`, `studio.worker.ts` |
| Run on the keyboard, Put on a layer | `src/ui/properties/StudioOutput.tsx`; operations `run_effect_program`, `set_layer_lights` |
| Reading, fitting, compiling (pure) | `src/model/lighting/studio.ts`, `program-*.ts` |

## States

- **Run on the keyboard** first, where the keyboard has `lighting.program` and an effect named Custom; otherwise **Breathe cells** (each key breathing) or **Solid cells** (one moment).
- **Not offered** on a keyboard without layer lights or programs (the tab is not listed).

## Actions and messages

- Run: Live "{effect} runs as the Custom effect"; Draft "{effect} waits in the draft: Send loads it and selects Custom".
- Put on {layer}: Draft "Added to the draft, press Send: {effect} goes on {layer}, {count} scene cells"; Live "Sent to the keyboard: {effect} is on {layer}, {count} scene cells". Friendly voice: "keys lit" for "scene cells".
- A refused Put or Run shows the operation's reason as a danger toast; Guard speaks for itself.

## What adapts

The ways onto the keyboard follow capabilities: `lighting.program` with a Custom effect for Run, `lighting.scenes` for Put.

## Tests

`src/ui/properties/StudioSection.test.tsx` (both voices), `StudioSection.click.test.tsx` (Run and Put in Draft and Live on the simulated Glove80 and the Go60 file; not offered on the plain 36 or a file without lighting); `src/model/lighting/studio.test.ts`.

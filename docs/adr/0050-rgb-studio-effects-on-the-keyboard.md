# 0050. RGB Studio effects on the keyboard

**Status:** Accepted

## Context

[RGB Studio](https://moosylog.github.io/rgb_studio/) (moosylog/rgb_studio) designs keyboard lighting in the browser. Each effect is JavaScript: a function of a key's place (`nx`, `ny`, 0–1), the time `t` in seconds and its settings `params`, returning a CSS colour, its settings described in a `/*CONFIG … CONFIG*/` JSON block. The firmware cannot run JavaScript. What a layer stores per key is a scene cell: Solid, Blink or Breathe, with a colour, a period and a phase, played on the firmware's animation clock. The MoErgo firmware's optional `custom-effects` feature adds an effect program: bytecode its PaletteFX Custom effect runs for every LED and frame, kept over four Rynk commands (`GetLightingProgramStatus`, `GetLightingProgramChunk`, `PutLightingProgramChunk`, `CommitLightingProgram`; the format is rmk-palettefx `src/program.rs`). Rynkbench has the same feature (its ADR 0025); this is the port, with one difference in how the program is written.

## Decision

- **A Layout properties tab, RGB Studio**, offered where the keyboard has layer scenes or effect programs. An ambient effect is pasted from Studio's code editor; its settings become controls; it is shown moving on this board, as the keyboard will draw it or as Studio does. The pasted text is kept in the browser (`SETTING_KEYS.studioEffect`).
- **The effect's code runs in a worker** (`ui/lighting/studio.worker.ts`), ended after 4 s, so pasted code never shares the page with the keyboard link and a loop that never returns cannot hang the app. Reading, drawing, fitting and compiling are pure (`model/lighting/studio.ts`, `program-*.ts`), ported from Rynkbench unchanged.
- **Run on the keyboard**, first and chosen by default where the keyboard has `lighting.program` and an effect named Custom: the effect, its settings baked in, is compiled to a program (a parser for the subset Studio's effects use, a compiler, and a reference VM that previews exactly what the keyboard draws); unsupported code is refused with the construct named. It is one operation, `run_effect_program`: the program and the Custom effect chosen, through Guard, the draft and Undo.
- **The program is part of the keyboard image** (`KeyboardImage.program`, ADR 0012, 0018), not a separate upload: one item, planned when it differs (before the effect that runs it is chosen), uploaded page by page and loaded by its CRC, and read back with everything else. In Draft it waits for Send; in Live it is sent at once, all or nothing. It is one of realtime lighting's kinds (ADR 0019), so whenever RGB Apply to the keyboard writes the effect, the program goes with it and Custom is never chosen without it. Rynkbench uploads it at once outside the draft; GLIDE4RMK's rule that something the keyboard stores joins the image decides it here.
- **Without a Custom effect, said plainly** where Run would be (the firmware's effect count, "Custom needs a build with it"), never a quiet fallback: the effect goes on a layer instead, and a layer's stored lights are drawn over the running effect, so the tab offers to turn that effect off (its value to 0, as RGB Effects' switch does; through `io.setExtensionState`, so Draft keeps it for Send). The MoErgo firmware's Custom effect is in an open pull request (moergo-rmk #30), not a release; the Go60 needs it built in (`custom-effects`).
- **Two ways onto a layer**, for any keyboard with layer scenes: a still frame, or each key breathing in its brightest colour with its peak where the effect's is, fitted from the effect's loop (found from the drawn frames). One operation, `set_layer_lights`, replaces the layer's own lights, status lights included. The tab says how close the keyboard comes to the effect.
- **Reactive effects stay in Studio**: they need key presses, which neither a program nor a layer scene receives.

## Alternatives

- Run Studio's JavaScript on the keyboard: the firmware cannot run JavaScript; a layer stores scene cells.

## Consequences

- A compiled effect runs exactly, apart from f32 rounding (hash-like effects such as Starry and Rain pick other keys than Studio); it is at most 1024 bytes, and the Custom effect also follows RGB Effects' speed and brightness. Rynkbench found all 21 of Studio's ambient presets compile, at 74 to 298 bytes.
- Every read of the keyboard (connect, Send's fresh read and read-back) reads the program too: up to eight 128-byte pages.
- A layout file keeps no program (the format is `moergo-rmk`'s), so a file's board runs none and saving a keyboard's layout leaves it out (`docs/todo.md`).
- The simulated Glove80 runs programs and has a Custom effect, so the tab works without a keyboard; it has not been tried on one. The keyboards in the RGB scheme report run a build with 12 effects and no Custom, so there Studio puts effects on a layer and says why.

## Kept true by

`src/model/lighting/studio.test.ts`, `src/ui/properties/StudioSection.click.test.tsx`

import { withTestWorkbench } from "../test/harness";
import { describe, expect, it, vi } from "vitest";
import { glove80Board } from "../session/mock/glove80";
import type { RynkSession } from "../session/types";
import { type WorkbenchIo } from "./io";
import type { WorkbenchState } from "../model/workbench-state";
import { draftOf } from "./draft/base";
import { mutableLighting } from "../sync";
import { busyOf } from "../model/busy-state";
import { compileStudioProgram } from "../model/lighting/program-compile";
import { defaultParams, parseStudioEffect, STARTER_EFFECT } from "../model/lighting/studio";
import { extensionLayersOf, extensionOf, lightingStateOf } from "../model/wanted";

/** A simulated Glove80 with realtime lighting on, in Live or Draft. */
async function withBoard(draft: boolean, check: (session: RynkSession, io: WorkbenchIo, state: () => WorkbenchState) => Promise<void>) {
  await withTestWorkbench(glove80Board, { mode: draft ? "draft" : "live", io: { realtimeLighting: () => true } },
    ({ session, io, state }) => check(session, io, state));
}

const lights = (state: WorkbenchState) => mutableLighting(state.lightingState!);

describe("realtime lighting (ADR 0019)", () => {
  it("in Draft: brightness reaches the keyboard at once and leaves nothing in the draft", async () => {
    await withBoard(true, async (session, io, state) => {
      io.setLightingState({ ...lights(state()), output_brightness: 42 });
      expect(lightingStateOf(state())?.output_brightness).toBe(42);
      await io.realtimeSettled();
      expect((await session.lighting.state()).output_brightness).toBe(42);
      expect(draftOf(state()).changes).toEqual([]);
      expect(state().history.past).toHaveLength(1);
    });
  });

  it("a drag writes the latest value, not every one", async () => {
    await withBoard(true, async (session, io, state) => {
      const write = vi.spyOn(session.lighting, "setState");
      for (const value of [10, 20, 30, 40, 50]) io.setLightingState({ ...lights(state()), output_brightness: value });
      await io.realtimeSettled();
      expect((await session.lighting.state()).output_brightness).toBe(50);
      expect(write.mock.calls.length).toBeLessThanOrEqual(2);
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("in Draft: Undo puts the keyboard back too", async () => {
    await withBoard(true, async (session, io, state) => {
      const before = lightingStateOf(state())!.output_brightness;
      io.setLightingState({ ...lights(state()), output_brightness: before === 7 ? 8 : 7 });
      await io.realtimeSettled();
      expect(await io.travel("undo")).toEqual({ ok: true });
      await io.realtimeSettled();
      expect((await session.lighting.state()).output_brightness).toBe(before);
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("in Draft: a failed write stays in the draft, for Send", async () => {
    await withBoard(true, async (session, io, state) => {
      vi.spyOn(session.lighting, "setState").mockRejectedValueOnce(new Error("busy"));
      io.setLightingState({ ...lights(state()), output_brightness: 3 });
      await io.realtimeSettled();
      expect(busyOf(state()).lightingError).toBe("busy");
      expect(draftOf(state()).changes.map(({ item }) => item.kind)).toEqual(["lightingState"]);
    });
  });

  it("in Live: a failed write puts the controls back as the keyboard holds them", async () => {
    await withBoard(false, async (session, io, state) => {
      const before = lightingStateOf(state())!.output_brightness;
      vi.spyOn(session.lighting, "setState").mockRejectedValueOnce(new Error("busy"));
      io.setLightingState({ ...lights(state()), output_brightness: before === 3 ? 4 : 3 });
      await io.realtimeSettled();
      expect(lightingStateOf(state())?.output_brightness).toBe(before);
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("writes an effect program with the effect that runs it, never the effect alone", async () => {
    await withBoard(true, async (session, io, state) => {
      const effect = parseStudioEffect(STARTER_EFFECT);
      if ("error" in effect) throw new Error(effect.error);
      const compiled = compileStudioProgram(effect, defaultParams(effect), { loopMs: 0 });
      if ("error" in compiled) throw new Error(compiled.error);
      const custom = glove80Board.extensionEffects!.effects.indexOf("Custom");
      expect(await io.apply("run_effect_program", { program: [...compiled.bytes], effect: custom })).toEqual({ ok: true });
      await io.travel("undo");
      await io.travel("redo");
      await io.realtimeSettled();
      expect((await session.lighting.extension()).state.effect).toBe(custom);
      expect(await session.lighting.readProgram()).toEqual([...compiled.bytes]);
      expect(draftOf(state()).changes).toEqual([]);
    });
  });

  it("an effect's speed goes at once too", async () => {
    await withBoard(true, async (session, io, state) => {
      const extension = extensionOf(state())!.state;
      for (const speed of [11, 22, 33]) io.setExtensionState({ ...extension, speed }, [], extensionLayersOf(state())?.overlay);
      await io.realtimeSettled();
      expect((await session.lighting.extension()).state.speed).toBe(33);
      expect(draftOf(state()).changes).toEqual([]);
    });
  });
});

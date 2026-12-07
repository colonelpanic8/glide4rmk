import { withTestWorkbench } from "../../test/harness";
import { describe, expect, it } from "vitest";
import { glove80Board } from "../../session/mock/glove80";
import type { RynkSession } from "../../session/types";
import type { WorkbenchAction, WorkbenchState } from "../../model/workbench-state";
import type { MorseProfileEntry } from "../../model/action-types";
import { type WorkbenchIo } from "../io";
import { draftOf } from "./base";
import { draftGroups } from "./changes";
import { layerMetadataOf, morseProfilesOf } from "../../model/wanted";
import { extensionOf, lightingStateOf, outputModeOf } from "../../model/wanted";

/** A simulated Glove80 in Draft, with the io the workbench uses. */
async function inDraft(
  check: (h: { session: RynkSession; io: WorkbenchIo; state: () => WorkbenchState; dispatch: (action: WorkbenchAction) => void }) => Promise<void>,
) {
  await withTestWorkbench(glove80Board, { mode: "draft" }, ({ session, io, state, dispatch }) => check({ session, io, state, dispatch }));
}

const kinds = (state: WorkbenchState) => draftOf(state).changes.map(({ item }) => item.kind);

describe("settings in Draft (ADR 0018)", () => {
  it("the lighting controls wait in the draft, show as you want them, and Send writes them", async () => {
    await inDraft(async ({ session, io, state }) => {
      const before = await session.lighting.state();
      const brightness = before.output_brightness === 40 ? 41 : 40;
      io.setLightingState({ output_enabled: before.output_enabled, output_brightness: brightness, background: before.background });
      const wake = outputModeOf(state())!.wake_layers === 0b100 ? 0b10 : 0b100;
      io.setWakeLayers(wake);
      expect((await session.lighting.state()).output_brightness).toBe(before.output_brightness);
      expect(lightingStateOf(state())?.output_brightness).toBe(brightness);
      expect(outputModeOf(state())?.wake_layers).toBe(wake);
      expect(kinds(state())).toEqual(["wakeLayers", "lightingState"]);
      expect(draftGroups(state())).toEqual([{ area: "lightingControls", count: 2 }]);

      expect(await io.applyBatch()).toEqual({ ok: true });
      expect((await session.lighting.state()).output_brightness).toBe(brightness);
      expect((await session.lighting.outputMode()).wake_layers).toBe(wake);
      expect(kinds(state())).toEqual([]);
    });
  });

  it("the effect and its overlay wait in the draft until Send", async () => {
    await inDraft(async ({ session, io, state }) => {
      const extension = extensionOf(state())!.state;
      const next = { ...extension, effect: extension.effect === 1 ? 2 : 1 };
      io.setExtensionState(next, [], undefined);
      expect((await session.lighting.extension()).state).toEqual(extension);
      expect(extensionOf(state())?.state).toEqual(next);
      expect(kinds(state())).toContain("extension");
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect((await session.lighting.extension()).state).toEqual(next);
      expect(kinds(state())).toEqual([]);
    });
  });

  it("a tap-hold profile, new or deleted, waits in the draft until Send", async () => {
    await inDraft(async ({ session, io, state }) => {
      const entry: MorseProfileEntry = { index: 0, name: "hrm", profile: state().want.morse[0].profile };
      expect(await io.apply("set_behavior", { kind: "profiles", slot: 0, value: entry.profile, name: entry.name })).toEqual({ ok: true });
      expect(morseProfilesOf(state())).toEqual([entry]);
      expect((await session.behavior.profiles()).entries).toEqual([]);
      expect(draftGroups(state())).toEqual([{ area: "profiles", count: 1 }]);
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect((await session.behavior.profiles()).entries).toEqual([entry]);

      expect(await io.apply("delete_behavior", { kind: "profiles", slot: 0 })).toEqual({ ok: true });
      expect(morseProfilesOf(state())).toEqual([]);
      expect((await session.behavior.profiles()).entries).toEqual([entry]);
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect((await session.behavior.profiles()).entries).toEqual([]);
      expect(kinds(state())).toEqual([]);
    });
  });

  it("a layer name changed on the keyboard meanwhile follows it when you had not changed it", async () => {
    await inDraft(async ({ session, io, state }) => {
      expect(await io.renameLayer(1, "Nav")).toEqual({ ok: true });
      await session.keymap.setLayerMetadata(2, { occupied: true, name: "Elsewhere" });
      expect(await io.applyBatch()).toEqual({ ok: true });
      expect(layerMetadataOf(state())?.[1].name).toBe("Nav");
      expect(layerMetadataOf(state())?.[2].name).toBe("Elsewhere");
      expect(kinds(state())).toEqual([]);
    });
  });
});

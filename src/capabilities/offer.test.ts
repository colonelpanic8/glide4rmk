import { describe, expect, it } from "vitest";
import { OFFERS, offer, type OfferContext } from "./offer";
import type { CapabilityId } from "./types";

const context = (ids: CapabilityId[], rest: Partial<OfferContext> = {}): OfferContext => ({
  capabilities: { has: (id) => ids.includes(id) },
  board: { magicLayer: false, firmwareUpdates: false },
  connected: true,
  ...rest,
});

describe("offer", () => {
  it("offers what has every capability, board fact and connection it needs", () => {
    expect(offer("device.splitLatency", context(["split", "bluetooth"]))).toEqual({ offered: true });
    expect(offer("device.bluetooth", context(["bluetooth"]))).toEqual({ offered: true });
    expect(offer("device.bluetooth", context(["bluetooth"], { connected: false }))).toEqual({ offered: false, missing: { kind: "connection" } });
    expect(offer("device.bluetooth", context([]))).toEqual({ offered: false, missing: { kind: "capability", id: "bluetooth" } });
    const magic = context(["lighting.rules"], { board: { magicLayer: true, firmwareUpdates: false }, connected: false });
    expect(offer("lighting.statusSetups", magic)).toEqual({ offered: true });
  });

  it("names the first thing missing", () => {
    expect(offer("device.splitLatency", context(["split"]))).toEqual({ offered: false, missing: { kind: "capability", id: "bluetooth" } });
    expect(offer("device.splitLatency", context(["split", "bluetooth"], { connected: false }))).toEqual({
      offered: false,
      missing: { kind: "connection" },
    });
    expect(offer("lighting.statusSetups", context(["lighting.rules"]))).toEqual({
      offered: false,
      missing: { kind: "board", fact: "magicLayer" },
    });
  });

  it("offers nothing that needs lighting on a board without it, whatever its profile says", () => {
    const plain = context(["combos", "behaviors.macros"], { board: { magicLayer: true, firmwareUpdates: true } });
    expect(offer("lighting.statusSetups", plain)).toEqual({ offered: false, missing: { kind: "capability", id: "lighting.rules" } });
    for (const id of Object.keys(OFFERS) as Array<keyof typeof OFFERS>) {
      const needs: readonly string[] = OFFERS[id].needs;
      if (needs.some((need) => need.startsWith("lighting"))) expect(offer(id, plain).offered).toBe(false);
    }
  });
});

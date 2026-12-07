import { describe, expect, it } from "vitest";
import type { LightingReplicaStatus, LightingReplicationMachine } from "../vendor/rynk-wasm/rynk_wasm";
import { otherHalfOf, readOtherHalf } from "./other-half";
import { unsupported } from "./unsupported";

const machine = (over: Partial<LightingReplicationMachine> = {}): LightingReplicationMachine => ({
  last_acked_revision: 7,
  awaiting_ack: false,
  generation: 3,
  link_up: true,
  durable_dirty: false,
  context_dirty: false,
  health: "Healthy",
  expected_digests: undefined,
  last_attested_age_ms: undefined,
  mismatch_count: 0,
  ...over,
});
const status = (replication: LightingReplicationMachine | undefined) => ({ replication }) as LightingReplicaStatus;

describe("the other half, from the keyboard's replication status", () => {
  it("is current once the keyboard has passed every change on and heard back", () => {
    expect(otherHalfOf(status(machine()))).toBe("current");
  });

  it("is behind while a change waits, a snapshot is unanswered, or replication is not healthy", () => {
    expect(otherHalfOf(status(machine({ durable_dirty: true })))).toBe("behind");
    expect(otherHalfOf(status(machine({ awaiting_ack: true })))).toBe("behind");
    // The state the firmware stays in when the other half's snapshot never fits its queue.
    expect(otherHalfOf(status(machine({ health: "Resynchronizing", durable_dirty: true })))).toBe("behind");
    expect(otherHalfOf(status(machine({ health: "Stale" })))).toBe("behind");
  });

  it("is unlinked when the halves are not connected", () => {
    expect(otherHalfOf(status(machine({ link_up: false, durable_dirty: true })))).toBe("unlinked");
  });

  it("says nothing for a keyboard in one piece, or firmware without the status", async () => {
    expect(otherHalfOf(status(undefined))).toBeNull();
    await expect(readOtherHalf(() => Promise.reject(unsupported("replica status")))).resolves.toBeNull();
    await expect(readOtherHalf(() => Promise.reject(new Error("link lost")))).rejects.toThrow("link lost");
  });
});

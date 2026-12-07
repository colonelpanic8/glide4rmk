import { describe, expect, it } from "vitest";
import type { LightingState } from "../vendor/rynk-wasm/rynk_wasm";
import { replaceInChunks } from "./link-lighting-reads";

/** A transaction that records what it was sent, in order. */
function recording(fail?: "commit") {
  const calls: string[] = [];
  return {
    calls,
    transaction: {
      begin: async (_revision: number, count: number) => (calls.push(`begin ${count}`), { id: 7 }),
      put: async (_id: number, offset: number, chunk: number[]) => void calls.push(`put ${offset}+${chunk.length}`),
      commit: async () => {
        calls.push("commit");
        if (fail === "commit") throw new Error("the keyboard did not answer");
        return {} as LightingState;
      },
      abort: async () => void calls.push("abort"),
    },
  };
}

describe("a table replaced in chunks", () => {
  it("says after each chunk how many cells have not been sent, 0 while the keyboard stores them", async () => {
    const { calls, transaction } = recording();
    await replaceInChunks(transaction, 1, Array.from({ length: 10 }, (_, i) => i), 4, (left) => calls.push(`left ${left}`));
    expect(calls).toEqual(["begin 10", "left 10", "put 0+4", "left 6", "put 4+4", "left 2", "put 8+2", "left 0", "commit"]);
  });

  it("aborts when the commit fails", async () => {
    const { calls, transaction } = recording("commit");
    await expect(replaceInChunks(transaction, 1, [1, 2], 4)).rejects.toThrow("did not answer");
    expect(calls).toEqual(["begin 2", "put 0+2", "commit", "abort"]);
  });
});

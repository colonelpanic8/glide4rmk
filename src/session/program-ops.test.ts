import { describe, expect, it } from "vitest";
import { crc32 } from "../model/lighting/program-format";
import { programOps } from "./program-ops";

/** A link's program commands over one stored program, served `page` bytes at a time. */
function fakeClient(stored: number[], page = 128) {
  const puts: number[] = [];
  const staged: number[] = [];
  let loaded = stored;
  const crc = () => (loaded.length > 0 ? crc32(Uint8Array.from(loaded)) : 0);
  const client = {
    get_lighting_program_status: async () => ({ capacity: 1024, len: loaded.length, crc: crc() }),
    get_lighting_program_chunk: async ({ offset }: { offset: number }) => ({
      offset,
      total: loaded.length,
      crc: crc(),
      bytes: loaded.slice(offset, offset + page),
    }),
    put_lighting_program_chunk: async ({ offset, bytes }: { offset: number; bytes: number[] }) => {
      puts.push(offset);
      staged.splice(offset, bytes.length, ...bytes);
    },
    commit_lighting_program: async ({ len, crc: sum }: { len: number; crc: number }) => {
      const next = staged.slice(0, len);
      if (len > 0 && crc32(Uint8Array.from(next)) !== sum) throw new Error("crc");
      loaded = next;
      return { capacity: 1024, len, crc: crc() };
    },
  };
  return { client, puts, loaded: () => loaded, change: (bytes: number[]) => (loaded = bytes) };
}

const run = <T,>(operation: () => Promise<T>) => operation();
const bytes = (length: number) => Array.from({ length }, (_, i) => (i * 7) % 256);

describe("effect programs over a link", () => {
  it("uploads a program page by page and loads it by its CRC", async () => {
    const link = fakeClient([]);
    const status = await programOps(link.client, run).writeProgram(bytes(300));
    expect(link.puts).toEqual([0, 128, 256]);
    expect(link.loaded()).toEqual(bytes(300));
    expect(status.len).toBe(300);
  });

  it("reads a program back page by page, and an empty one as empty", async () => {
    expect(await programOps(fakeClient(bytes(300), 100).client, run).readProgram()).toEqual(bytes(300));
    expect(await programOps(fakeClient([]).client, run).readProgram()).toEqual([]);
  });

  it("refuses a read the program changed under", async () => {
    const link = fakeClient(bytes(300));
    const read = link.client.get_lighting_program_chunk;
    link.client.get_lighting_program_chunk = async (request) => {
      const chunk = await read(request);
      link.change(bytes(260));
      return chunk;
    };
    await expect(programOps(link.client, run).readProgram()).rejects.toThrow(/changed while it was read/);
  });
});

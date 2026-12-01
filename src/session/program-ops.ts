// Effect programs over a Rynk link (MoErgo's `custom-effects`): the loaded
// program's status, its bytes read page by page, and an upload staged page by
// page then loaded. The keyboard checks the CRC, so a lost page refuses the
// load rather than running a torn program.

import type {
  CommitLightingProgramRequest,
  LightingProgramChunk,
  LightingProgramChunkRequest,
  LightingProgramStatus,
  PutLightingProgramChunkRequest,
} from "../vendor/rynk-wasm/rynk_wasm";
import { crc32 } from "../model/lighting/program-format";
import type { LightingOps } from "./types";

interface ProgramClient {
  get_lighting_program_status(): Promise<LightingProgramStatus>;
  get_lighting_program_chunk(request: LightingProgramChunkRequest): Promise<LightingProgramChunk>;
  put_lighting_program_chunk(request: PutLightingProgramChunkRequest): Promise<void>;
  commit_lighting_program(request: CommitLightingProgramRequest): Promise<LightingProgramStatus>;
}

/** The most program bytes one write carries (the protocol's page). */
const PROGRAM_CHUNK = 128;

const crcOf = (bytes: readonly number[]) => crc32(Uint8Array.from(bytes));

async function readProgram(client: ProgramClient): Promise<number[]> {
  const bytes: number[] = [];
  let total = 1;
  let crc = 0;
  while (bytes.length < total) {
    const chunk = await client.get_lighting_program_chunk({ offset: bytes.length });
    if (bytes.length > 0 && (chunk.total !== total || chunk.crc !== crc)) throw new Error("the effect program changed while it was read");
    ({ total, crc } = chunk);
    if (chunk.bytes.length === 0 && bytes.length < total) throw new Error("the keyboard sent an empty page of its effect program");
    bytes.push(...chunk.bytes);
  }
  if (bytes.length !== total || (total > 0 && crcOf(bytes) !== crc)) throw new Error("the effect program read back does not match its CRC");
  return bytes;
}

export function programOps(
  client: ProgramClient,
  run: <T>(operation: () => Promise<T>) => Promise<T>,
): Pick<LightingOps, "programStatus" | "readProgram" | "writeProgram"> {
  return {
    programStatus: () => run(() => client.get_lighting_program_status()),
    readProgram: () => run(() => readProgram(client)),
    writeProgram: (bytes) =>
      run(async () => {
        for (let offset = 0; offset < bytes.length; offset += PROGRAM_CHUNK) {
          await client.put_lighting_program_chunk({ offset, bytes: bytes.slice(offset, offset + PROGRAM_CHUNK) });
        }
        return client.commit_lighting_program({ len: bytes.length, crc: bytes.length > 0 ? crcOf(bytes) : 0 });
      }),
  };
}

// The simulated firmware's effect program (MoErgo's `custom-effects`): the one
// program its extension's Custom effect runs, checked and loaded as the
// firmware does, or refused whole.

import type { LightingProgramStatus } from "../../vendor/rynk-wasm/rynk_wasm";
import { crc32, PROGRAM_MAX, validateStudioProgram } from "../../model/lighting/program-format";
import type { LightingOps } from "../types";
import { unsupported } from "../unsupported";
import { latency } from "./latency";

/** The program ops of a simulated board; every call rejects as unsupported unless it is `enabled`. */
export function mockProgramOps(enabled: () => boolean): Pick<LightingOps, "programStatus" | "readProgram" | "writeProgram"> {
  let program: number[] = [];
  const status = (): LightingProgramStatus => {
    if (!enabled()) throw unsupported("effect programs");
    return { capacity: PROGRAM_MAX, len: program.length, crc: program.length > 0 ? crc32(Uint8Array.from(program)) : 0 };
  };
  return {
    programStatus: () => latency(status),
    readProgram: () =>
      latency(() => {
        status();
        return [...program];
      }),
    writeProgram: (bytes) =>
      latency(() => {
        status();
        const checked = bytes.length === 0 ? null : validateStudioProgram(Uint8Array.from(bytes));
        if (checked && "error" in checked) throw new Error(`the keyboard refused the program: ${checked.error}`);
        program = [...bytes];
        return status();
      }),
  };
}

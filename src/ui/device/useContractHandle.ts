// The session contract by hand (src/session/contract.ts): with
// `localStorage.setItem("rynk:contract", "1")`, a connected workbench puts
// `rynkContract()` on the page, so a real keyboard can be checked against the
// promises the simulated boards keep. Off unless set; nothing on the page shows it.

import { useEffect } from "react";
import { contractEnabled } from "../../session/contract-flag";
import type { runContract } from "../../session/contract";
import type { RynkSession } from "../../session/types";

type ContractHandle = (options?: { writes?: boolean }) => ReturnType<typeof runContract>;

export function useContractHandle(session: RynkSession): void {
  useEffect(() => {
    if (!contractEnabled()) return;
    const page = globalThis as typeof globalThis & { rynkContract?: ContractHandle };
    page.rynkContract = async (options) => {
      const { runContract: run } = await import("../../session/contract");
      const results = await run(session, options);
      console.table(results);
      return results;
    };
    return () => {
      delete page.rynkContract;
    };
  }, [session]);
}

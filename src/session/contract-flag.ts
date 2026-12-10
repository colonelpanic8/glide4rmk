// Opt-in flag for exposing `rynkContract()` on the page (src/session/contract.ts).
// Kept separate from the contract suite so production bundles only load the
// runner when the flag is set.

/** Whether a connected workbench offers `rynkContract()` on the page: set by hand, never by the app. */
export function contractEnabled(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem("rynk:contract") === "1";
  } catch {
    return false;
  }
}

// Both voices of the app's words (src/ui/terms.ts), for screen tests: a screen
// that uses useTerms is checked in each. The voice is set as a screen's
// Friendly | RMK pill sets it, for this workbench only, so the test setup puts
// it back after each test.

import { setSessionWording, type Wording } from "../ui/terms";

export const VOICES: readonly Wording[] = ["technical", "friendly"];

/** Speaks in `wording` until the test ends. */
export function speak(wording: Wording): void {
  setSessionWording(wording);
}

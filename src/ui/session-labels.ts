import type { TermLookup } from "./terms";

/** Human-readable labels for the transport/workspace behind a session. */
export function sessionKindLabel(kind: string, term: TermLookup): string {
  switch (kind) {
    case "offline":
      return "File";
    case "mock":
      return "Mock";
    case "webhid":
      return "USB · HID";
    case "webserial":
      return "USB · Serial";
    case "webbluetooth":
      return term("ble.name");
    case "native":
      return "Native";
    case "nativeble":
      return `${term("ble.name")} · Native`;
    default:
      return kind;
  }
}

/** Why a way of connecting cannot work here, and what would make it work.
 *  Shown on the connect screen instead of a greyed-out card. */
export const UNAVAILABLE_REASON: Record<string, string> = {
  native: "needs the GLIDE4RMK desktop app",
  nativeble: "needs the GLIDE4RMK desktop app",
  webhid: "needs Chrome or Edge on a computer",
  webserial: "needs Chrome or Edge on a computer",
  webbluetooth: "needs Chrome or Edge",
  mock: "is off in this build",
};

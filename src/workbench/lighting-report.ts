// One line about a keyboard's lighting for the firmware team: the board, the
// firmware as it reports itself, its effects and whether it has Custom, the
// scene-cell limit and what is used, and the LEDs and stored cells per half
// where the keyboard says which half an LED is on. Pure: from the connect
// bundle and the workbench state, so a test, a Flow or the screen gets the
// same line (Device → Session diagnostics shows it).

import { firmwareFactsOf, resolveCapabilities } from "../capabilities";
import type { ConnectedBundle, WorkbenchState } from "../model/workbench-state";
import { PROGRAM_EFFECT } from "../model/lighting/program-format";
import { differentLights } from "../model/lighting/sources";
import { ledNodesOf } from "./apply";

const version = ({ major, minor, patch }: { major: number; minor: number; patch?: number }) =>
  patch === undefined ? `${major}.${minor}` : `${major}.${minor}.${patch}`;

/** LEDs and stored scene cells on each half, by which half the keyboard puts each LED on. */
function halves(bundle: Pick<ConnectedBundle, "caps" | "model">, stored: readonly { led_id: number }[]): string | null {
  if (!bundle.caps.is_split) return null;
  const nodes = ledNodesOf(bundle);
  const nodeOf = (led: number) => nodes[led] ?? 0;
  const leds = bundle.model.keys.flatMap((key) => (key.ledId === undefined ? [] : [key.ledId]));
  const side = (node: number, name: string) =>
    `${name} half ${leds.filter((led) => nodeOf(led) === node).length} LEDs, ${stored.filter((cell) => nodeOf(cell.led_id) === node).length} stored cells`;
  return `${side(0, "left")}; ${side(1, "right")}`;
}

/** The report, one line, ready to paste. */
export function lightingReport(bundle: ConnectedBundle, state: Pick<WorkbenchState, "base" | "want">): string {
  const capabilities = resolveCapabilities(firmwareFactsOf(bundle));
  const board = bundle.boardProfile ? `${bundle.info.product_name} (${bundle.boardProfile.id})` : bundle.info.product_name;
  const effects = bundle.extensionEffectNames;
  const program = capabilities.get("lighting.program");
  const scenes = capabilities.get("lighting.scenes");
  const parts = [
    `board ${board}`,
    `transport ${bundle.session.kind}`,
    `firmware ${bundle.build ? `"${bundle.build.label}"` : "build not reported"}`,
    `RMK ${version(bundle.info.rmk_version)}`,
    `Rynk ${version(bundle.protocol)}`,
    capabilities.has("lighting.extension")
      ? `effects ${effects.length}, Custom ${effects.includes(PROGRAM_EFFECT) ? "yes" : "no"}, programs ${program ? `up to ${program.bytes} bytes` : "no"}`
      : "effects none",
    scenes ? `scene cells ${state.base.scenes.length} stored of ${scenes.slots}, ${state.want.scenes.length} wanted` : "scene cells none",
    scenes?.styles !== undefined
      ? `scene styles ${differentLights(state.base.scenes)} stored of ${scenes.styles}, ${differentLights(state.want.scenes)} wanted`
      : null,
    halves(bundle, state.base.scenes),
    bundle.caps.is_split ? "firmware version from the central half only" : null,
  ];
  return `GLIDE4RMK lighting: ${parts.filter((part) => part !== null).join("; ")}`;
}

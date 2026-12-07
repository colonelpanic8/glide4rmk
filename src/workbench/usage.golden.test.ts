import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { analyzeUsage, type UsageInput, type UsageReport } from "./usage";
import { hidStep, type SendKind } from "../model/macros";
import type { HidKeyCode } from "../model/action-types";

interface GoldenCase {
  name: string;
  input: unknown;
  expected: UsageReport;
}

// Read as text rather than imported: the file is large, and an import would
// make the type checker infer a type for all of it.
const golden = JSON.parse(
  readFileSync(fileURLToPath(new URL("./usage.golden.json", import.meta.url)), "utf8"),
) as GoldenCase[];

// Golden outputs of the usage analysis, produced by the implementation that
// walked the keymap by hand, before it was ported onto the reference graph
// (src/domain). Each case is an input and the exact report that implementation
// gave. Do not regenerate these to make a change pass: a difference is a
// change in what the report says.
//
// One change was meant (ADR 0053): a combo's or a fork's trigger is matched,
// never performed, so it no longer counts as a use. The 14 cases where a
// trigger named a slot were updated for that alone: the trigger's sites left
// the slot's refs (a profile's count fell by its trigger references), and a
// slot left with none gained its "nothing references it" warning; layers,
// combos, forks and every other warning are as they were.
//
// A second (ADR 0061): a trigger turns no layer on. The 36 cases where a
// trigger named a layer were updated for that alone: the trigger left the
// layer's activators, the layer's reachability followed, and with it the
// "unreachable" and "nothing activates it" warnings and a combo's "scoped to
// unreachable" one. A trigger naming a layer that does not exist is still
// warned of; every other field is as it was.
//
// The cases hold each macro as its decoded steps, in the shape steps had then
// (a key step as `{ kind, code }`); the decoder is replaced by one that reads
// them in today's shape. Macro previews are compared as empty.

type OldStep = { kind: SendKind; code: HidKeyCode };
const fakeDecode = ((macros: OldStep[][]) => macros.map((steps) => ({ steps: steps.map((step) => hidStep(step.kind, step.code)) }))) as never;

// The cases hold each combo as it was then: one `layer`, absent for every
// layer. Today a combo carries a layer mask.
type OldCombo = Record<string, { layer?: number }>;
function withLayerMasks(input: unknown): UsageInput {
  const old = input as UsageInput & { combos?: OldCombo[] };
  const combos = (old.combos ?? []).map((combo) =>
    Object.fromEntries(
      Object.entries(combo).map(([kind, { layer, ...rest }]) => [kind, { ...rest, layers: layer === undefined ? 0xffffffff : 2 ** layer }]),
    ),
  );
  return { ...old, combos } as unknown as UsageInput;
}

/** The report as the earlier implementation gave it: without macro previews,
 *  without the structured sites, verdicts and what each slot names, added since (checked separately
 *  below), and a profile's uses as a count. */
function asBefore(report: UsageReport): unknown {
  return {
    ...report,
    layers: report.layers.map(({ activatorSites: _sites, ...layer }) => layer),
    morse: report.morse.map(({ refSites: _sites, use: _use, refersTo: _to, ...slot }) => slot),
    macros: report.macros.map(({ refSites: _sites, use: _use, refersTo: _to, ...macro }) => ({ ...macro, preview: "" })),
    profiles: report.profiles.map(({ refSites: _sites, use: _use, refersTo: _to, refs, ...profile }) => ({ ...profile, refs: refs.length })),
    forks: report.forks.map(({ use: _use, refersTo: _to, ...fork }) => fork),
  };
}

describe("usage analysis: golden cases", () => {
  it("has cases that exercise the report", () => {
    expect(golden.length).toBeGreaterThan(50);
  });

  for (const testCase of golden) {
    it(testCase.name, () => {
      const report = analyzeUsage(withLayerMasks(testCase.input), fakeDecode);
      expect(asBefore(report)).toEqual(testCase.expected);

      // The structured sites say the same as the plain ones.
      for (const layer of report.layers) expect(layer.activatorSites.map((s) => s.label)).toEqual(layer.activators);
      for (const slot of [...report.morse, ...report.macros, ...report.profiles]) {
        expect(slot.refSites.map((s) => s.label)).toEqual(slot.refs);
        // One answer per slot: a count and a verdict never disagree.
        expect(slot.use === "used").toBe(slot.refs.length > 0);
      }
    });
  }
});

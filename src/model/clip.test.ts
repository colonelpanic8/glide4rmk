import { describe, expect, it } from "vitest";
import type { KeyAction } from "../vendor/rynk-wasm/rynk_wasm";
import { noModifiers } from "./slots";
import { parseKeyClip, sameClip, serializeKeyAction, serializeKeyClip, type KeyClip } from "./clip";

const one = (text: string) => {
  const clip = parseKeyClip(text);
  return clip?.keys.length === 1 ? clip.keys[0].action : null;
};

describe("the key clipboard's text", () => {
  it("reads a version 1 clip as one key, a complete structured KeyAction", () => {
    const action: KeyAction = {
      TapHold: [
        { KeyWithModifier: ["Kc1", { ...noModifiers(), left_shift: true }] },
        { LayerOnWithModifier: [3, { ...noModifiers(), left_ctrl: true, right_alt: true }] },
        7,
      ],
    } as KeyAction;

    const clip = parseKeyClip(serializeKeyAction(action));

    expect(clip).toEqual({ board: null, keys: [{ place: { row: 0, col: 0 }, action }], behaviors: [] });
    expect(clip?.keys[0].action).not.toBe(action);
  });

  it("round-trips a group with its places and the behaviors it uses", () => {
    const clip: KeyClip = {
      board: "glove80",
      keys: [
        { place: { row: 0, col: 0 }, action: { Morse: 2 } as KeyAction },
        { place: { row: 1, col: -1 }, action: "Transparent" },
        { place: { thumb: 3, side: "other" }, action: "No" },
      ],
      behaviors: [
        { kind: "morse", slot: 2, value: { actions: [[1, "No"]], profile: {} }, name: "dance", description: "" },
        { kind: "profiles", slot: 1, value: {}, name: "hrm", description: "home row", positions: [{ row: 3, col: 2 }] },
      ],
    };
    expect(parseKeyClip(serializeKeyClip(clip))).toEqual(clip);
  });

  it("rejects labels, ordinary JSON, and unknown versions", () => {
    expect(parseKeyClip("Enter")).toBeNull();
    expect(parseKeyClip('{"Single":{"Key":{"Hid":"A"}}}')).toBeNull();
    expect(parseKeyClip('{"kind":"rynkbench/key-action","version":2,"action":"No"}')).toBeNull();
    expect(parseKeyClip('{"kind":"rynkbench/keys","version":3,"keys":[],"behaviors":[]}')).toBeNull();
  });

  it("rejects malformed actions, places and behaviors before they can enter optimistic state", () => {
    expect(one('{"kind":"rynkbench/key-action","version":1,"action":{"TapHold":null}}')).toBeNull();
    expect(one('{"kind":"rynkbench/key-action","version":1,"action":{"Single":{"Modifier":{}}}}')).toBeNull();
    const v2 = (keys: unknown, behaviors: unknown = []) => JSON.stringify({ kind: "rynkbench/keys", version: 2, board: null, keys, behaviors });
    expect(parseKeyClip(v2([]))).toBeNull();
    expect(parseKeyClip(v2([{ place: { row: 0 }, action: "No" }]))).toBeNull();
    expect(parseKeyClip(v2([{ place: { thumb: 1, side: "up" }, action: "No" }]))).toBeNull();
    expect(parseKeyClip(v2([{ place: { row: 0, col: 0 }, action: "No" }], [{ kind: "forks", slot: 0, value: {} }]))).toBeNull();
    expect(parseKeyClip(v2([{ place: { row: 0, col: 0 }, action: "No" }], [{ kind: "macros", slot: 0, value: [] }]))).toBeNull();
  });
});

describe("whether two clips are the same", () => {
  const clip: KeyClip = {
    board: "glove80",
    keys: [
      { place: { row: 0, col: 0 }, action: { Morse: 2 } as KeyAction },
      { place: { row: 1, col: 1 }, action: "Transparent" },
    ],
    behaviors: [{ kind: "morse", slot: 2, value: { actions: [[1, "No"]], profile: {} }, name: "dance", description: "" }],
  };

  it("is the same whatever order the keys were picked in, and after a round-trip", () => {
    expect(sameClip(clip, { ...clip, keys: [...clip.keys].reverse() })).toBe(true);
    expect(sameClip(clip, parseKeyClip(serializeKeyClip(clip))!)).toBe(true);
  });

  it("differs by a key, its place, a behavior or the board", () => {
    expect(sameClip(clip, { ...clip, keys: [clip.keys[0], { place: { row: 1, col: 1 }, action: "No" }] })).toBe(false);
    expect(sameClip(clip, { ...clip, keys: [clip.keys[0], { place: { row: 1, col: 2 }, action: "Transparent" }] })).toBe(false);
    expect(sameClip(clip, { ...clip, behaviors: [{ ...clip.behaviors[0], name: "other" }] })).toBe(false);
    expect(sameClip(clip, { ...clip, board: "go60" })).toBe(false);
    expect(sameClip(clip, { ...clip, keys: [clip.keys[0]] })).toBe(false);
  });
});

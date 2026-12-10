import { describe, expect, it } from "vitest";
import { LIGHT_ACTIONS, SYSTEM_ACTIONS } from "./action-catalog";

describe("action catalog", () => {
  it("lists each system and lighting action once with a label and hint", () => {
    for (const catalog of [SYSTEM_ACTIONS, LIGHT_ACTIONS]) {
      const ids = catalog.map((entry) => entry.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const entry of catalog) {
        expect(entry.label.trim().length).toBeGreaterThan(0);
        expect(entry.hint.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("excludes ClearEeprom and flags Bootloader and Reboot as dangerous", () => {
    expect(SYSTEM_ACTIONS.map((entry) => entry.id)).not.toContain("ClearEeprom");
    const dangerous = SYSTEM_ACTIONS.filter((entry) => "danger" in entry && entry.danger).map((entry) => entry.id);
    expect(dangerous).toEqual(["Bootloader", "Reboot"]);
  });

  it("keeps the primary lighting output controls first", () => {
    expect(LIGHT_ACTIONS.slice(0, 7).map((entry) => entry.id)).toEqual([
      "BacklightOn",
      "BacklightOff",
      "BacklightToggle",
      "OutputModeCycle",
      "BacklightDown",
      "BacklightUp",
      "BacklightStep",
    ]);
  });
});

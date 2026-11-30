// A wire value written the way RMK's Rust code spells it: enum variants with
// their fields, `TapHold(Key(Hid(A)), Modifier(LGui), 3)`. For the RMK voice
// where no layout file can be written (a board without document tools), and as
// a short form of what the keyboard holds. Pure.

const MODIFIER_NAMES: Record<string, string> = {
  left_ctrl: "LCtrl",
  left_shift: "LShift",
  left_alt: "LAlt",
  left_gui: "LGui",
  right_ctrl: "RCtrl",
  right_shift: "RShift",
  right_alt: "RAlt",
  right_gui: "RGui",
};

/** A record of booleans named by `names`, written as the ones that are set. */
function flags(value: Record<string, unknown>, names: Record<string, string>): string | null {
  const keys = Object.keys(value);
  if (keys.length === 0 || !keys.every((key) => key in names && typeof value[key] === "boolean")) return null;
  const set = keys.filter((key) => value[key]).map((key) => names[key]);
  return set.length ? set.join(" | ") : "none";
}

export function rynkNotation(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value === null || value === undefined) return "None";
  if (Array.isArray(value)) return value.map(rynkNotation).join(", ");
  const record = value as Record<string, unknown>;
  const modifiers = flags(record, MODIFIER_NAMES);
  if (modifiers) return modifiers;
  const keys = Object.keys(record);
  if (keys.length === 1) return `${keys[0]}(${rynkNotation(record[keys[0]])})`;
  return `{ ${keys.map((key) => `${key}: ${rynkNotation(record[key])}`).join(", ")} }`;
}

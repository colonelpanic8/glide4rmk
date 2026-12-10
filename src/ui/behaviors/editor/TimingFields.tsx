// Tap timing, a tap pattern's own or a profile's: every field of it (named
// once, in model/morse-timing.ts), each left empty following the keyboard's
// defaults. RMK's words in the technical voice.

import type { MorseMode, MorseProfile } from "../../../model/action-types";
import { withSwitch, type TimingMillis, type TimingSwitch } from "../../../model/morse-timing";
import { TextInput } from "../../kit";
import { MORSE_MODES } from "../../morse-profile";
import { useTerms, type TermId } from "../../terms";

const SELECT = "rounded-lg border border-line bg-well px-2 py-1 text-body text-ink";
const ROW = "flex items-center justify-between gap-3 text-body text-mute";

/** The fields in the order they are shown, each with its words. */
const FIELDS: ReadonlyArray<{ millis: TimingMillis; term: TermId } | { switch: TimingSwitch; term: TermId }> = [
  { millis: "hold_timeout_ms", term: "timing.hold" },
  { millis: "gap_timeout_ms", term: "timing.gap" },
  { millis: "quick_tap_timeout_ms", term: "timing.quickTap" },
  { switch: "unilateral_tap", term: "timing.unilateral" },
  { switch: "opposite_hand_hold", term: "timing.oppositeHold" },
  { switch: "enable_flow_tap", term: "timing.flow" },
  { millis: "prior_idle_time_ms", term: "timing.idle" },
  { switch: "retro_tap", term: "timing.retro" },
  { switch: "hold_trigger_on_release", term: "timing.release" },
];

export function TimingFields({ value, onChange }: { value: MorseProfile; onChange: (next: MorseProfile) => void }) {
  const term = useTerms();
  const millis = (label: TermId, key: TimingMillis) => (
    <label key={key} className={ROW}>
      {term(label)}
      <span className="flex items-center gap-1.5">
        <TextInput
          type="number"
          min={0}
          max={5000}
          placeholder="default"
          value={value[key] ?? ""}
          onChange={(event) => onChange({ ...value, [key]: event.target.value === "" ? undefined : Number(event.target.value) })}
          className="w-24 text-right"
        />
        <span className="text-faint">ms</span>
      </span>
    </label>
  );
  const choice = (label: TermId, key: TimingSwitch) => (
    <label key={key} className={ROW}>
      {term(label)}
      <select
        value={value[key] === undefined ? "default" : value[key] ? "on" : "off"}
        onChange={(event) => onChange(withSwitch(value, key, event.target.value === "default" ? undefined : event.target.value === "on"))}
        className={SELECT}
      >
        <option value="default">Default</option>
        <option value="on">On</option>
        <option value="off">{term("state.off")}</option>
      </select>
    </label>
  );
  return (
    <div className="flex flex-col gap-2">
      <label className={ROW}>
        {term("timing.mode")}
        <select
          value={value.mode ?? "default"}
          onChange={(event) => onChange({ ...value, mode: event.target.value === "default" ? undefined : (event.target.value as MorseMode) })}
          className={SELECT}
        >
          <option value="default">Default</option>
          {MORSE_MODES.map((mode) => (
            <option key={mode.id} value={mode.id}>
              {mode.label}
            </option>
          ))}
        </select>
      </label>
      {FIELDS.map((field) => ("millis" in field ? millis(field.term, field.millis) : choice(field.term, field.switch)))}
    </div>
  );
}

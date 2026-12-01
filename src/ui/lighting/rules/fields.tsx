// The small fields every condition of a lighting rule is built from: a
// condition turned on or off, a percentage bound, an optional enum and a slot
// number. "any" (blank) always means the condition does not narrow.

import type { ReactNode } from "react";
import { TextInput } from "../../kit";

/** A condition's heading with the box that turns it on; its fields below while on. */
export function Condition({
  label,
  on,
  onToggle,
  children,
}: {
  label: ReactNode;
  on: boolean;
  onToggle: (on: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-line-soft pt-2">
      <label className="flex cursor-pointer items-center justify-between text-body text-mute">
        <span>{label}</span>
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} className="accent-(--color-accent)" />
      </label>
      {on && children}
    </div>
  );
}

/** A percentage bound that may be absent. Empty means "no bound", which is a
 *  distinct condition from 0 — the firmware treats them differently. */
export function LevelField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-body text-mute">
      {label}
      <span className="flex items-center gap-1">
        <TextInput
          type="number"
          min={0}
          max={100}
          placeholder="any"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          className="w-[74px] py-1 text-right"
        />
        <span className="min-w-5 shrink-0 text-small text-faint">%</span>
      </span>
    </label>
  );
}

/** A select over an optional enum condition, where "any" clears it. */
export function OptionalSelect<T extends string>({
  label,
  value,
  options,
  render,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: T[];
  render: (value: T) => string;
  onChange: (value: T | undefined) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-body text-mute">
      {label}
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : (e.target.value as T))}
        className="rounded-lg border border-line bg-well px-2 py-1 text-body text-ink"
      >
        <option value="">any</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {render(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A small non-negative slot number, blank when the condition is unset. */
export function SlotField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-body text-mute">
      {label}
      <TextInput
        type="number"
        min={0}
        placeholder="any"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
        className="w-[74px] py-1 text-right"
      />
    </label>
  );
}

/** The select every condition field uses. */
export const SELECT = "rounded-lg border border-line bg-well px-2 py-1 text-body text-ink";

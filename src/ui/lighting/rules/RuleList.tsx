// The rule table in order: each row names its key, conditions and effect, and
// moves earlier or later or goes. Order is the meaning (later rules win), so
// the list is never sorted. Hovering a row lights its key on the canvas.

import { cssEmissiveRgb } from "../../../model/lighting/color";
import { describeRuleConditions } from "../../../model/lighting/firmware-rules";
import { describeEffect, effectRgb } from "../../../model/lighting/effect";
import type { Rule, Rules } from "../../../model/lighting/rules";
import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from "../../icons";
import { cx } from "../../kit";
import { useWorkbench } from "../../state";

// The open rule is tracked by identity, not by position, so list edits and
// whole-table rewrites cannot leave the editor pointed at someone else's rule.
// React keys follow the same identity.
const ruleKeys = new WeakMap<Rule, number>();
let nextRuleKey = 0;
function ruleKey(rule: Rule): number {
  let key = ruleKeys.get(rule);
  if (key === undefined) {
    key = nextRuleKey++;
    ruleKeys.set(rule, key);
  }
  return key;
}

const ICON_BUTTON = "cursor-pointer rounded p-1 text-faint transition-colors duration-120";

export function RuleList({
  rules,
  selected,
  onOpen,
  onMove,
  onDrop,
  ledName,
  nameOf,
  isRuleActive,
}: {
  rules: Rules;
  selected: number | null;
  /** Opens a rule, or closes it (null). */
  onOpen: (rule: Rule | null) => void;
  onMove: (index: number, to: number) => void;
  onDrop: (index: number) => void;
  ledName: (id: number) => string;
  nameOf: (layer: number) => string;
  /** When connected, whether this rule matches the keyboard's live state. */
  isRuleActive?: (rule: Rule) => boolean;
}) {
  const { dispatch } = useWorkbench();
  if (rules.length === 0) return null;
  return (
    <div className="mt-2 flex flex-col gap-1">
      {rules.map((entry, index) => {
        const cell = entry.cell;
        const open = index === selected;
        const active = isRuleActive?.(entry) ?? false;
        return (
          <div
            key={ruleKey(entry)}
            className={cx("rounded-lg border transition-colors duration-120", open ? "border-accent-deep bg-accent-dim/20" : "border-line-soft bg-well")}
            onPointerEnter={() => dispatch({ type: "hoverLeds", leds: [cell.led_id] })}
            onPointerLeave={() => dispatch({ type: "hoverLeds", leds: null })}
          >
            <div className="flex items-center gap-1.5 px-1.5 py-1">
              <span className="tnum w-4 shrink-0 text-center text-caption text-faint">{index + 1}</span>
              <button
                type="button"
                onClick={() => onOpen(open ? null : entry)}
                title={`${ledName(cell.led_id)} · ${describeRuleConditions(entry, nameOf)}`}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: cssEmissiveRgb(effectRgb(cell.effect)) }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink">{ledName(cell.led_id)}</span>
                  <span className="block truncate text-caption text-faint">
                    {describeRuleConditions(entry, nameOf)} · {describeEffect(cell.effect)}
                  </span>
                </span>
                {active && <span className="shrink-0 text-caption font-medium text-ok">active</span>}
              </button>
              <button
                type="button"
                title="Move earlier — later rules win"
                disabled={index === 0}
                onClick={() => onMove(index, index - 1)}
                className={`${ICON_BUTTON} hover:text-ink disabled:cursor-not-allowed disabled:opacity-30`}
              >
                <ArrowUpIcon size={11} />
              </button>
              <button
                type="button"
                title="Move later — later rules win"
                disabled={index === rules.length - 1}
                onClick={() => onMove(index, index + 1)}
                className={`${ICON_BUTTON} hover:text-ink disabled:cursor-not-allowed disabled:opacity-30`}
              >
                <ArrowDownIcon size={11} />
              </button>
              <button type="button" title="Remove this rule" onClick={() => onDrop(index)} className={`${ICON_BUTTON} hover:text-danger`}>
                <TrashIcon size={11} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// What a layout file keeps beside the keys as one named line of text (add-on
// modules, ADR 0028; marked key groups, ADR 0057). MoErgo JSON keeps it in
// `layout_parameters`, whose values are strings in MoErgo's schema. The TOML
// format rejects unknown fields, so a TOML file keeps it as a comment line
// before its first table, `# <field> = "<text>"`, as behavior descriptions are
// kept (ADR 0020); other tools ignore it. Pure text work on the renderer's output.

import type { ConfigFormat } from "./document";

const tomlLine = (field: string) => new RegExp(`^# ${field} = "(.*)"\\s*$`);

/** The note's text in the file, or undefined when it says nothing. */
export function noteFromFile(text: string, format: ConfigFormat, field: string): string | undefined {
  if (format === "toml") {
    const line = tomlLine(field);
    for (const one of text.split("\n")) {
      if (one.trimStart().startsWith("[")) break;
      const found = one.match(line);
      if (found) return found[1];
    }
    return undefined;
  }
  try {
    const value = (JSON.parse(text) as { layout_parameters?: Record<string, unknown> })?.layout_parameters?.[field];
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The file with the note set to this text (and no line or field when it is empty). */
export function withNote(text: string, format: ConfigFormat, field: string, value: string): string {
  if (format === "toml") {
    const line = tomlLine(field);
    const lines = text.split("\n");
    const first = lines.findIndex((one) => one.trimStart().startsWith("["));
    const head = (first < 0 ? lines : lines.slice(0, first)).filter((one) => !line.test(one));
    const rest = first < 0 ? [] : lines.slice(first);
    return [...(value ? [`# ${field} = "${value}"`] : []), ...head, ...rest].join("\n");
  }
  const json = JSON.parse(text) as { layout_parameters?: Record<string, unknown> };
  const { [field]: _old, ...params } = json.layout_parameters ?? {};
  json.layout_parameters = value ? { ...params, [field]: value } : params;
  const indent = text.match(/^\{\s*\n([ \t]+)/)?.[1] ?? (text.includes("\n") ? 2 : 0);
  return JSON.stringify(json, null, indent) + (text.endsWith("\n") ? "\n" : "");
}

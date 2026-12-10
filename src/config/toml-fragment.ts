// Pieces of a rendered layout file (MoErgo TOML), for showing one key with what
// it uses: its token in its layer's `keys`, and the tables it refers to. It
// reads the text the renderer wrote, so what it shows is what a save writes.
// Pure text; it never parses or changes a layout.

/** A layer's `keys` split into one token per matrix cell, row by row; `--` is
 *  a cell without a key. Commas and spaces inside parentheses stay in the token. */
export function splitKeys(keys: string): string[] {
  const tokens: string[] = [];
  let depth = 0;
  let token = "";
  for (const char of keys) {
    if (/\s/.test(char) && depth === 0) {
      if (token) tokens.push(token);
      token = "";
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") depth = Math.max(0, depth - 1);
    token += char;
  }
  if (token) tokens.push(token);
  return tokens;
}

interface Block {
  header: string;
  lines: string[];
}

/** The file cut at each table header; what precedes the first is left out. */
function blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const line of text.split("\n")) {
    const header = /^\s*(\[\[?[^\]]+\]\]?)\s*$/.exec(line)?.[1];
    if (header) out.push({ header, lines: [line] });
    else out[out.length - 1]?.lines.push(line);
  }
  return out;
}

const nameOf = (header: string) => header.replace(/^\[+|\]+$/g, "");
const trimmed = (lines: readonly string[]) => lines.join("\n").replace(/\s+$/, "");

/** Each `[[name]]` entry, in file order, with its own sub-tables
 *  (`[[macro.operations]]` stays with its `[[macro]]`). */
export function arrayEntries(text: string, name: string): string[] {
  const out: string[][] = [];
  let open = false;
  for (const block of blocks(text)) {
    const own = nameOf(block.header);
    if (block.header === `[[${name}]]`) {
      out.push([...block.lines]);
      open = true;
    } else if (open && own.startsWith(`${name}.`)) out[out.length - 1].push(...block.lines);
    else open = false;
  }
  return out.map(trimmed);
}

/** The `[name]` table, without its sub-tables, or null. */
export function table(text: string, name: string): string | null {
  const block = blocks(text).find((candidate) => candidate.header === `[${name}]`);
  return block ? trimmed(block.lines) : null;
}

/** The `[[layer]]` entry of `layer` (in file order), with any `layer.*` sub-tables, or null. */
export function layerEntry(text: string, layer: number): string | null {
  if (layer < 0) return null;
  return arrayEntries(text, "layer")[layer] ?? null;
}

/** The token of one key: layer `layer` (in file order), matrix offset `offset`. */
export function keyToken(text: string, layer: number, offset: number): string | null {
  const entry = layerEntry(text, layer);
  const keys = entry ? /keys\s*=\s*"""([\s\S]*?)"""/.exec(entry)?.[1] : undefined;
  if (keys === undefined) return null;
  return splitKeys(keys)[offset] ?? null;
}

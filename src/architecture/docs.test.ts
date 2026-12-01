// The docs stay true to the code (todo 19; modelled on GLIDE's docsPaths.test.js):
//  1. every file or folder a page names in `code` exists, and every relative link resolves;
//  2. every ADR a page names ("ADR 0012", "0021" in a list after it, "amended by 0022") exists;
//  3. every "todo N" a page names is an item of docs/todo.md;
//  4. every ADR's Status line is one of the allowed forms, and the records it names exist.
// An ADR is history: only its Status line and its "Kept true by" section are claims about
// today, so only those are checked for paths. Not checked: fenced blocks (drawings),
// placeholders (`<id>`, `*`, `{…}`, `…`), web addresses, and the names listed below.
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(__dirname, "../..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const markdown = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (statSync(join(ROOT, path)).isDirectory()) return name === "adr" ? [] : markdown(path);
    return name.endsWith(".md") ? [path] : [];
  });

/** Pages whose every sentence is about today. */
const PAGES = ["README.md", "AGENTS.md", "CLAUDE.md", "flows/README.md", ...markdown("docs"), "docs/adr/README.md"];
const ADR_FILES = readdirSync(join(ROOT, "docs/adr")).filter((name) => /^\d{4}-.+\.md$/.test(name));
const ADRS = new Set(ADR_FILES.map((name) => name.slice(0, 4)));

/** Pages that also name another repository's files (GLIDE's, RMK's), so their paths are not checked. */
const OTHER_REPOS = new Set(["docs/glide-parity.md", "docs/more-rmk-keyboards.md", "docs/ux-brief.md"]);
/** Names that are not files of this repository on purpose. */
const ELSEWHERE = new Set(["src/vendor/rynk-wasm", "vendor/", "vendor/rynk-wasm", "wasm-out/", "dist/", "result/", "node_modules/"]);

const SKIP_DIRS = new Set(["node_modules", "dist", ".git", "vendor", "target", "gen"]);
function allNames(dir: string, out = new Set<string>()): Set<string> {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    out.add(name);
    if (statSync(path).isDirectory()) allNames(path, out);
  }
  return out;
}
const NAMES = allNames(ROOT);
const BASES = ["", "src", "src/ui", "src/workbench"];

const FILE = /^\.?[\w./-]+\.(ts|tsx|js|mjs|json|md|css|toml|flows|yml|nix|sh|lock|html)$/;
const FOLDER = /^[\w.-]+(\/[\w.-]+)*\/$/;
const PLACEHOLDER = /[<>*{}…$#@ ]|^https?:|^\.\.\./;

const prose = (md: string) => md.replace(/```[\s\S]*?```/g, "");

export function codePaths(md: string): string[] {
  return [...prose(md).matchAll(/`([^`\n]+)`/g)]
    .map((m) => m[1].replace(/[),.:;]+$/, "").replace(/:\d+(–\d+)?$/, ""))
    .filter((p) => !PLACEHOLDER.test(p) && (FILE.test(p) || FOLDER.test(p)));
}

function exists(path: string): boolean {
  if (ELSEWHERE.has(path) || path.startsWith("dev/")) return true; // dev/: GLIDE's own files, named as GLIDE's
  if (!path.includes("/") || /^[\w.-]+\/$/.test(path)) return NAMES.has(path.replace(/\/$/, ""));
  return BASES.some((base) => existsSync(join(ROOT, base, path)));
}

export function adrNumbers(md: string): string[] {
  const text = prose(md);
  const found: string[] = [];
  for (const m of text.matchAll(/\b(?:ADRs?|(?:amended|extended|replaced(?: in part)?) by)\s+(\d{4}(?:(?:,\s*|,? and |\s*\/\s*)\d{4})*)/g)) {
    found.push(...m[1].match(/\d{4}/g)!);
  }
  return found;
}

const TODO_ITEMS = new Set([...read("docs/todo.md").matchAll(/^(\d+)\. /gm)].map((m) => m[1]));
export function todoNumbers(md: string): string[] {
  const found: string[] = [];
  for (const m of prose(md).matchAll(/\btodo (?:items? )?(\d+(?:(?:,\s*|,? and )\d+)*)/g)) found.push(...m[1].match(/\d+/g)!);
  return found;
}

/** The allowed Status forms (docs/adr/README.md). */
export const STATUS = /^(?:Proposed|Replaced by \d{4}|Accepted(?:; (?:amended|extended|replaced in part) by \d{4}(?:, \d{4})*)*)$/;

const links = (md: string) =>
  [...prose(md).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1].split("#")[0]).filter((p) => p && !/^[a-z]+:/i.test(p));

describe("the docs name only what exists", () => {
  it("reads the pages", () => expect(PAGES.length).toBeGreaterThan(15));

  for (const page of PAGES) {
    it(page, () => {
      const md = read(page);
      const missing = {
        files: OTHER_REPOS.has(page) ? [] : [...new Set(codePaths(md))].filter((p) => !exists(p)),
        links: [...new Set(links(md))].filter((p) => !existsSync(join(ROOT, dirname(page), p))),
        adrs: [...new Set(adrNumbers(md))].filter((n) => !ADRS.has(n)),
        todos: page === "docs/todo.md" ? [] : [...new Set(todoNumbers(md))].filter((n) => !TODO_ITEMS.has(n)),
      };
      expect(missing, `${page}: a file was renamed or removed, a link is wrong, or an ADR or todo item does not exist`).toEqual({
        files: [],
        links: [],
        adrs: [],
        todos: [],
      });
    });
  }
});

describe("every ADR", () => {
  for (const file of ADR_FILES) {
    it(file, () => {
      const md = read(`docs/adr/${file}`);
      const status = md.match(/^\*\*Status:\*\* (.*)$/m)?.[1].trim() ?? "";
      const kept = md.split(/^## Kept true by$/m)[1] ?? "";
      const problems = {
        status: STATUS.test(status) ? [] : [status],
        statusAdrs: (status.match(/\d{4}/g) ?? []).filter((n) => !ADRS.has(n)),
        keptFiles: codePaths(kept).filter((p) => !exists(p)),
      };
      expect(problems, `${file}: Status must be Accepted, Proposed or Replaced by NNNN, optionally with "; amended by NNNN"`).toEqual({
        status: [],
        statusAdrs: [],
        keptFiles: [],
      });
    });
  }
});

describe("the checks themselves", () => {
  it("find paths, ADRs and todo items, and skip drawings and placeholders", () => {
    const md = "See `src/ui/terms.ts`, `ui/<id>.tsx` and ADR 0012, 0021 and 0022; todo 1, 2.\n```\n`src/nowhere.ts`\n```";
    expect(codePaths(md)).toEqual(["src/ui/terms.ts"]);
    expect(adrNumbers(md)).toEqual(["0012", "0021", "0022"]);
    expect(todoNumbers(md)).toEqual(["1", "2"]);
  });
  it("allow only the Status forms the ADR index explains", () => {
    for (const ok of ["Accepted", "Proposed", "Replaced by 0008", "Accepted; amended by 0023, 0046", "Accepted; replaced in part by 0014"]) {
      expect(STATUS.test(ok), ok).toBe(true);
    }
    for (const bad of ["Accepted.", "Accepted, #46", "Accepted (decided with the owner)", "Superseded"]) expect(STATUS.test(bad), bad).toBe(false);
  });
});

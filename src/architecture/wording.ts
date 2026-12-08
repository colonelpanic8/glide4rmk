// The app's own words come from one table in two voices (src/ui/terms.ts and its parts,
// ADR 0006): a screen asks `useTerms()` for a term and never spells it out.
// This guard finds a screen that writes a term's text as a literal string —
// JSX text, a prop, a menu label, a message — in either voice, so the screen
// would not follow the voice the person chose.
//
// It reads the code, not the screen: a string literal or JSX text whose whole
// text is a term's (trimmed, case kept). A literal that cannot be shown is left
// alone: compared (`kind === "Morse"`), a `case`, a type, an import, a property
// name or an index, and the props that are never text (`key`, `id`,
// `className`, `data-…`). A term inside a longer sentence is not found; such a
// sentence becomes a term of its own when its screen is worked on.
//
// Pure: it works on file text, so the rule can be tested without a file system.

import ts from "typescript";

export interface WordingFinding {
  file: string;
  line: number;
  text: string;
  term: string;
}

/** The table itself: src/ui/terms.ts and its parts, src/ui/terms-<part>.ts. */
const TABLE = /^src\/ui\/terms(-[a-z]+)?\.ts$/;

/** Only production screens: src/ui, without tests and without the table itself. */
export function isWordingChecked(path: string): boolean {
  return path.startsWith("src/ui/") && /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !TABLE.test(path);
}

const NEVER_TEXT = /^(key|id|className|class|style|type|role|href|src|name|htmlFor|tone|variant|size|testId|data-.*)$/;

const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.InKeyword,
]);

/** Whether a literal sits where it can never be shown. */
function neverShown(node: ts.Node): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isBinaryExpression(parent) && COMPARISONS.has(parent.operatorToken.kind)) return true;
  if (ts.isCaseClause(parent)) return true;
  if (ts.isLiteralTypeNode(parent) || ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) return true;
  if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) return true;
  if ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) && parent.name === node) return true;
  if (ts.isPropertyAssignment(parent) && ts.isIdentifier(parent.name) && NEVER_TEXT.test(parent.name.text)) return true;
  const attribute = ts.isJsxExpression(parent) ? parent.parent : parent;
  if (attribute && ts.isJsxAttribute(attribute) && NEVER_TEXT.test(attribute.name.getText())) return true;
  return false;
}

/** Each term's text, in both voices, to the term's id. */
export function termTexts(terms: Record<string, { technical: string; friendly: string }>): Map<string, string> {
  const texts = new Map<string, string>();
  for (const [id, term] of Object.entries(terms)) {
    for (const text of [term.technical, term.friendly]) if (!texts.has(text)) texts.set(text, id);
  }
  return texts;
}

/** Literal terms in the given files (path from the repository root to text). */
export function findLiteralTerms(files: Record<string, string>, texts: Map<string, string>): WordingFinding[] {
  const found: WordingFinding[] = [];
  for (const [file, code] of Object.entries(files)) {
    if (!isWordingChecked(file)) continue;
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: ts.Node) => {
      let text: string | null = null;
      if (ts.isJsxText(node)) text = node.text.trim();
      else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !neverShown(node)) text = node.text.trim();
      const term = text ? texts.get(text) : undefined;
      if (text && term) {
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        found.push({ file, line, text, term });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

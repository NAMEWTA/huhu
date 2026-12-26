import ignore from "ignore";

const MAX_RULE_BYTES = 64 * 1024;
const MAX_LINE_CHARACTERS = 1024;
const encoder = new TextEncoder();

export class DisplayIgnoreError extends Error {
  constructor(
    readonly line: number,
    reason: string,
  ) {
    super("第 " + line + " 行：" + reason);
    this.name = "DisplayIgnoreError";
  }
}

/** The display projection receives only canonical, already authorized entries. */
export type DisplayEntryKind = "file" | "dir" | "symlink";
export type DisplayIgnoreMatch = { hidden: false } | { hidden: true; line: number; pattern: string };

export interface DisplayIgnoreMatcher {
  readonly text: string;
  isHidden(path: string, kind: DisplayEntryKind): boolean;
  match(path: string, kind: DisplayEntryKind): DisplayIgnoreMatch;
}

function validatePattern(line: string, number: number) {
  let body = number === 1 && line.startsWith("\uFEFF") ? line.slice(1) : line;
  if (body.startsWith("#")) return;
  if (body.startsWith("!")) body = body.slice(1);

  // Inspect escape-decoded literal segments only to reject coordinates outside
  // the rule's root. This is validation, not an alternative glob matcher.
  // Git ignores unescaped trailing spaces; the stored line is never trimmed.
  let end = body.length;
  while (end > 0 && body[end - 1] === " ") {
    let escapes = 0;
    for (let i = end - 2; i >= 0 && body[i] === "\\"; i--) escapes++;
    if (escapes % 2 === 1) break;
    end--;
  }
  const coordinate = body.slice(0, end).replace(/\\(.)/gu, "$1");
  if (/^[a-zA-Z]:/.test(coordinate.replace(/^\/+/u, "")) || coordinate.split("/").includes(".."))
    throw new DisplayIgnoreError(number, "规则只能引用资料库根目录内的相对路径。");
}

/** Preserve every line and escape, changing only CRLF to LF. Stop at the first invalid line. */
export function normalizeDisplayIgnore(input: string): string {
  const lines: string[] = [];
  let offset = 0;
  let bytes = 0;
  for (let number = 1; ; number++) {
    const newline = input.indexOf("\n", offset);
    const end = newline < 0 ? input.length : newline;
    const endOfLine = newline >= 0 && end > offset && input[end - 1] === "\r" ? end - 1 : end;
    // Even astral characters use at most two UTF-16 units; avoid creating an
    // enormous substring before applying the character limit.
    if (endOfLine - offset > MAX_LINE_CHARACTERS * 2) throw new DisplayIgnoreError(number, "单行最多 1024 个字符。");
    const line = input.slice(offset, endOfLine);
    if ([...line].length > MAX_LINE_CHARACTERS) throw new DisplayIgnoreError(number, "单行最多 1024 个字符。");
    if (line.includes("\0")) throw new DisplayIgnoreError(number, "规则中不能包含 NUL 字符。");
    if (line.includes("\r")) throw new DisplayIgnoreError(number, "只支持 LF 或 CRLF 换行。");
    bytes += encoder.encode(line).byteLength + (number === 1 ? 0 : 1);
    if (bytes > MAX_RULE_BYTES) throw new DisplayIgnoreError(number, "规则文本最多 64 KiB（UTF-8）。");
    validatePattern(line, number);
    lines.push(line);
    if (newline < 0) break;
    offset = newline + 1;
  }
  return lines.join("\n");
}

function assertCanonicalPath(path: string): void {
  if (
    !path ||
    path.includes("\0") ||
    path.includes("\n") ||
    path.includes("\r") ||
    path.includes("\\") ||
    /^[a-zA-Z]:/.test(path) ||
    path.split("/").some((segment) => !segment || segment === "." || segment === "..")
  )
    throw new RangeError("显示规则需要规范的 Vault 相对 POSIX 路径。");
}

function matchPath(path: string, kind: DisplayEntryKind): string {
  assertCanonicalPath(path);
  // Symlinks are projected as links, not implicitly followed to directories.
  return kind === "dir" ? path + "/" : path;
}

/** Create the root-anchored, escaped display rule for an already authorized item. */
export function literalDisplayIgnoreRule(path: string, kind: DisplayEntryKind): string {
  assertCanonicalPath(path);
  const literal = [...path].map((char) => ("*?[]#! ".includes(char) ? "\\" + char : char)).join("");
  return "/" + literal + (kind === "dir" ? "/" : "");
}

/**
 * Compile exactly one immutable rule snapshot. The owner reuses this result
 * only within its current Vault and rule version; false is never permission.
 * No disk access, tree enumeration, global caching or visibility expansion.
 */
export function compileDisplayIgnore(input: string): DisplayIgnoreMatcher {
  const text = normalizeDisplayIgnore(input);
  const lines = text.split("\n");
  const rules = ignore({ ignorecase: false });
  for (const [index, line] of lines.entries()) {
    if (!line) continue;
    // Git strips a BOM only at the start of the file; ignore strips a BOM at
    // the start of each added pattern. Preserve a later BOM as a literal.
    const pattern = index > 0 && line.startsWith("\uFEFF") ? "\\" + line : line;
    rules.add({ pattern, mark: String(index + 1) });
  }
  return Object.freeze({
    text,
    isHidden(path: string, kind: DisplayEntryKind) {
      return rules.test(matchPath(path, kind)).ignored;
    },
    match(path: string, kind: DisplayEntryKind): DisplayIgnoreMatch {
      const result = rules.test(matchPath(path, kind));
      if (!result.ignored) return { hidden: false };
      const line = Number(result.rule?.mark);
      const pattern = lines[line - 1];
      if (!Number.isSafeInteger(line) || line < 1 || pattern === undefined)
        throw new Error("显示规则匹配的行号不可用。");
      return { hidden: true, line, pattern };
    },
  });
}

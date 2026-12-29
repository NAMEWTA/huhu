import { literalDisplayIgnoreRule, normalizeDisplayIgnore, type DisplayEntryKind } from "./display-ignore.js";

type ParsedLiteral = { path: string; directory: boolean; negative: boolean; prefix: string; ends: number[] };

/** Only invert anchored literal rules. Do not infer coordinates from glob/negation matches. */
export function parseDisplayLiteral(line: string, first = false): ParsedLiteral | null {
  let i = first && line.startsWith("\uFEFF") ? 1 : 0;
  const negative = line[i] === "!";
  if (negative) i++;
  if (line[i++] !== "/") return null;
  const prefix = line.slice(0, i - 1);
  const directory = line.endsWith("/");
  const end = directory ? line.length - 1 : line.length;
  let path = "";
  const ends: number[] = [i];
  for (; i < end;) {
    let ch = line[i++]!;
    if (ch === "\\") {
      if (i >= end) return null;
      ch = line[i++]!;
      if (ch === "\\" || ch === "/" || ch === "\r" || ch === "\n") return null;
    } else if ("*?[".includes(ch) || (ch === " " && i === end)) return null;
    path += ch;
    ends.push(i);
  }
  try {
    literalDisplayIgnoreRule(path, directory ? "dir" : "file");
  } catch {
    return null;
  }
  return { path, directory, negative, prefix, ends };
}

/** Replace only the decoded path prefix, retaining the original suffix bytes and line order. */
export function relocateDisplayIgnoreLiterals(text: string, from: string, to: string, isDir: boolean): string {
  literalDisplayIgnoreRule(from, "file");
  const target = literalDisplayIgnoreRule(to, "file");
  const lines = text.split("\n");
  const result = lines
    .map((line, index) => {
      const item = parseDisplayLiteral(line, index === 0);
      if (!item || (!isDir && item.directory)) return line;
      if (item.path !== from && !(isDir && item.path.startsWith(from + "/"))) return line;
      return item.prefix + target + line.slice(item.ends[from.length]);
    })
    .join("\n");
  return result === text ? text : normalizeDisplayIgnore(result);
}

export interface DisplayLiteralEntry {
  path: string;
  kind: DisplayEntryKind;
}

/** Edit only explicitly selected, authorized positive literals. Never consume unrelated rows or reorder text. */
export function changeDisplayIgnoreLiterals(
  text: string,
  add: readonly DisplayLiteralEntry[],
  remove: readonly DisplayLiteralEntry[],
): string {
  const key = (path: string, directory: boolean) => JSON.stringify([path, directory]);
  const additions = new Map(
    add.map((item) => [key(item.path, item.kind === "dir"), literalDisplayIgnoreRule(item.path, item.kind)]),
  );
  const removals = new Set(
    remove.map((item) => {
      literalDisplayIgnoreRule(item.path, item.kind);
      return key(item.path, item.kind === "dir");
    }),
  );
  for (const value of removals) if (additions.has(value)) throw new Error("同一个字面项不能同时添加和移除。");
  // The terminal newline is a separator already available for the next new rule. Leave all other blank lines untouched.
  const lines = text === "" ? [] : text.split("\n");
  const terminal = text.endsWith("\n");
  if (terminal) lines.pop();
  let firstRemoved = false;
  const kept = lines.filter((line, index) => {
    const item = parseDisplayLiteral(line, index === 0);
    if (!item || item.negative) return true;
    // An anchored literal without a final slash also selects a real directory.
    // A directory-only rule must survive removal of a file or symlink at that path.
    const directory = key(item.path, true);
    const either = key(item.path, false);
    additions.delete(directory);
    if (!item.directory) additions.delete(either);
    const remove = removals.has(directory) || (!item.directory && removals.has(either));
    if (index === 0) firstRemoved = remove;
    return !remove;
  });
  // Preserve a later literal BOM instead of moving it to byte zero as the file marker.
  if (firstRemoved && kept[0]?.startsWith("\uFEFF")) kept.unshift("");
  kept.push(...additions.values());
  let next = kept.join("\n");
  if (terminal && kept.length) next += "\n";
  return normalizeDisplayIgnore(next);
}

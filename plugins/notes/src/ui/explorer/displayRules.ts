import type { DisplayEntryKind, DisplayIgnoreMatcher } from "../../shared/display-ignore.js";
import { literalDisplayIgnoreRule } from "../../shared/display-ignore.js";
export type DisplayHidden = (path: string, kind: DisplayEntryKind) => boolean;
export const showAllDisplayEntries: DisplayHidden = () => false;
export function displayHidden(matcher: DisplayIgnoreMatcher | undefined): DisplayHidden {
  return matcher
    ? (path, kind) => {
        try {
          return matcher.isHidden(path, kind);
        } catch (e) {
          if (e instanceof RangeError) return false;
          throw e;
        }
      }
    : showAllDisplayEntries;
}
/** Preserve ordered text, comments, blank lines and exact duplicate rules. */
export function appendDisplayLiteral(text: string, path: string, kind: DisplayEntryKind) {
  const rule = literalDisplayIgnoreRule(path, kind);
  return text + (text.length && !text.endsWith("\n") ? "\n" : "") + rule;
}
/** 1-based version-bound line: remove just this line, not matching siblings. */
export function removeDisplayLine(text: string, line: number): string {
  const rows = text.split("\n");
  if (!Number.isSafeInteger(line) || line < 1 || line > rows.length) throw new Error("规则已变化，请重新读取。");
  // A literal BOM on a later line would become the file marker if it moved
  // to byte zero. Leave that one separator in place when deleting line one.
  if (line === 1 && rows[1]?.startsWith("\uFEFF")) rows[0] = "";
  else rows.splice(line - 1, 1);
  return rows.join("\n");
}
export function displayRuleLines(text: string) {
  return text
    .split("\n")
    .map((raw, index) => ({ raw, line: index + 1 }))
    .filter(({ raw, line }) => {
      const value = line === 1 && raw.startsWith("\uFEFF") ? raw.slice(1) : raw;
      return value.trim() !== "" && !value.startsWith("#");
    });
}

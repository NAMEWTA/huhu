import { compareReviewText } from "@huhu/contracts/line-diff-review";
import { parsePatch } from "diff";

export interface SplitRow {
  kind: "same" | "change" | "remove" | "add";
  left?: number | null;
  right?: number | null;
  old?: string | undefined;
  new?: string | undefined;
}
export interface UnifiedRow {
  kind: "same" | "remove" | "add";
  left?: number;
  right?: number;
  text: string;
}
export interface DiffResult {
  split: SplitRow[];
  unified: UnifiedRow[];
  added: number;
  removed: number;
}

/** Keep the original line display, removing only LF as the old row builder did. */
const displayLine = (value: string) => (value.endsWith("\n") ? value.slice(0, -1) : value);

function diffRowBuilder() {
  const result: DiffResult = { split: [], unified: [], added: 0, removed: 0 };
  let left = 1;
  let right = 1;
  return {
    result,
    seek(oldStart: number, newStart: number) {
      left = oldStart;
      right = newStart;
    },
    same(text: string) {
      result.split.push({ kind: "same", left, right, old: text, new: text });
      result.unified.push({ kind: "same", left: left++, right: right++, text });
    },
    change(before: readonly string[], after: readonly string[]) {
      result.removed += before.length;
      result.added += after.length;
      before.forEach((text, index) => result.unified.push({ kind: "remove", left: left + index, text }));
      after.forEach((text, index) => result.unified.push({ kind: "add", right: right + index, text }));
      for (let index = 0; index < Math.max(before.length, after.length); index++) {
        const old = before[index];
        const next = after[index];
        result.split.push({
          kind: old === undefined ? "add" : next === undefined ? "remove" : "change",
          left: old === undefined ? null : left++,
          right: next === undefined ? null : right++,
          old,
          new: next,
        });
      }
    },
  };
}

/** 行级差异（并排 + 统一两种行表）。逻辑取自原型 review-components.jsx。 */
export function buildDiffRows(before: string, after: string, ignoreWhitespace = false): DiffResult {
  const compared = compareReviewText(before, after, { ignoreWhitespace, maxEditLength: 12000 });
  if (!compared) throw new Error("差异超过计算预算，请导出两个版本后使用本地差异工具查看。");
  const rows = diffRowBuilder();
  let next = 0;
  for (const hunk of compared.hunks) {
    // A matching whitespace-normalized span displays the after-side token
    // exactly as the previous diffLines implementation did.
    compared.after.slice(next, hunk.b0).map(displayLine).forEach(rows.same);
    rows.change(
      compared.before.slice(hunk.a0, hunk.a1).map(displayLine),
      compared.after.slice(hunk.b0, hunk.b1).map(displayLine),
    );
    next = hunk.b1;
  }
  compared.after.slice(next).map(displayLine).forEach(rows.same);
  return rows.result;
}

/** One immutable comparison input/result, owned by the actual caller. Never a write authorization. */
declare const reviewTextBrand: unique symbol;
export type PreparedTextReview = Readonly<{
  readonly [reviewTextBrand]: true;
  before: string;
  after: string;
  ignoreWhitespace: boolean;
  result: DiffResult | { error: string };
}>;

/** Shared existing exact compute and resource bounds, for body and summary alike. */
export function prepareTextReview(before: string, after: string, ignoreWhitespace = false): PreparedTextReview {
  let result: PreparedTextReview["result"];
  try {
    result =
      before.length + after.length > 800000
        ? { error: "文档较大，双版本合计超过 800,000 字符；请下载原文，使用本地差异工具审阅。" }
        : buildDiffRows(before, after, ignoreWhitespace);
  } catch (e) {
    result = { error: e instanceof Error ? e.message : String(e) };
  }
  return Object.freeze({ before, after, ignoreWhitespace, result }) as PreparedTextReview;
}

/** 只渲染 Git 提供的 hunk，保留原文件行号和 hunk 之间的空档。 */
export function buildPatchRows(patch: string): DiffResult {
  const rows = diffRowBuilder();
  for (const file of parsePatch(patch)) {
    for (const hunk of file.hunks) {
      rows.seek(hunk.oldStart, hunk.newStart);
      const before: string[] = [];
      const after: string[] = [];
      function flush() {
        rows.change(before, after);
        before.length = 0;
        after.length = 0;
      }
      for (const line of hunk.lines) {
        const text = line.slice(1);
        if (line.startsWith("-")) before.push(text);
        else if (line.startsWith("+")) after.push(text);
        else if (line.startsWith(" ")) {
          flush();
          rows.same(text);
        }
      }
      flush();
    }
  }
  return rows.result;
}

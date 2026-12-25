import { codeRanges } from "../markdown/codeRanges.js";

export interface WikiLink {
  target: string;
  alias: string | null;
  heading: string | null;
}

/** 去掉围栏代码块、缩进代码块与行内代码，避免解析其中的 [[...]]（共享 codeRanges）。 */
export function stripCode(markdown: string): string {
  let out = "";
  let cursor = 0;
  for (const [a, b] of codeRanges(markdown)) {
    out += markdown.slice(cursor, a);
    cursor = b;
  }
  return out + markdown.slice(cursor);
}

/** 解析 [[目标]]、[[目标|别名]]、[[目标#标题]]。 */
export function parseWikiLinks(markdown: string): WikiLink[] {
  // Removing code ranges cannot introduce an absent opening bracket. Do not
  // test for a contiguous "[[": code removal can join two separate brackets.
  if (!markdown.includes("[")) return [];
  const out: WikiLink[] = [];
  for (const m of stripCode(markdown).matchAll(/\[\[([^[\]\n]+?)\]\]/g)) {
    const raw = m[1] ?? "";
    const [left = "", alias] = raw.split("|", 2) as [string, string | undefined];
    const [target = "", heading] = left.split("#", 2) as [string, string | undefined];
    if (target.trim())
      out.push({ target: target.trim(), alias: alias?.trim() || null, heading: heading?.trim() || null });
  }
  return out;
}

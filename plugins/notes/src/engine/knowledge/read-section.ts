import { errors } from "@huhu/contracts";
import { knowledgeTerms } from "@huhu/vault";
import { codeRanges, splitDocument } from "@huhu/vault/markdown";

const normalize = (value: string) => knowledgeTerms(value.trim());
const anchor = (value: string) =>
  normalize(value)
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s+/gu, "-");

export function markdownHeadings(text: string) {
  const { body } = splitDocument(text);
  const ranges = codeRanges(body);
  const headings: Array<{ start: number; depth: number; label: string }> = [];
  const line = /[^\n]*(?:\n|$)/g;
  let previous: { text: string; start: number } | undefined;
  let range = 0;
  for (const row of body.matchAll(line)) {
    const start = row.index;
    const value = row[0].replace(/\r?\n$/, "");
    while (ranges[range] && ranges[range]![1] <= start) range++;
    const current = ranges[range];
    if (current && current[0] <= start && start < current[1]) {
      previous = undefined;
      continue;
    }
    const atx = /^ {0,3}(#{1,6})[\t ]+(.+?)[\t ]*$/.exec(value);
    const underline = /^ {0,3}(=+|-+)[\t ]*$/.exec(value);
    if (atx) {
      headings.push({ start, depth: atx[1]!.length, label: atx[2]!.replace(/[\t ]+#+$/, "") });
      previous = undefined;
    } else if (underline && previous) {
      headings.push({ start: previous.start, depth: underline[1]![0] === "=" ? 1 : 2, label: previous.text });
      previous = undefined;
    } else {
      previous = value.trim() ? { start, text: value } : undefined;
    }
  }
  return headings;
}

export function readMarkdownSection(text: string, requested: string) {
  const { body } = splitDocument(text);
  const headings = markdownHeadings(text);
  const select = normalize(requested.replace(/^#/, ""));
  const index = headings.findIndex(({ label }) => normalize(label) === select || anchor(label) === select);
  if (index === -1) throw errors.notFound("找不到指定小节");
  const section = headings[index]!;
  const next = headings.find(({ start, depth }) => start > section.start && depth <= section.depth);
  return body.slice(section.start, next?.start ?? body.length);
}

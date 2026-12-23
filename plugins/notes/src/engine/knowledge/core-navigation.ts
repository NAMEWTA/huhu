import type { MemoryRecord } from "./memory.js";
import { safeEvidenceText } from "./evidence-filter.js";

const labels = { preference: "偏好", fact: "事实", decision: "决策", experience: "经验", reference: "参考" };
const purposes = {
  preference: "核对使用偏好",
  fact: "核对事实和时效",
  decision: "查阅决定及依据",
  experience: "参考既有经验",
  reference: "定位参考资料",
};

type MemoryLabel = Pick<MemoryRecord, "id" | "type" | "statement">;

export function memoryTitle(row: MemoryLabel, authored?: string) {
  const body = row.statement.trim();
  const title = authored?.trim();
  if (title && !title.includes(body) && safeEvidenceText(title)) return title;
  const first = Array.from(body.split(/\r?\n/u)[0]!);
  const hint =
    first.length >= 8 ? first.slice(0, Math.min(16, Math.floor(first.length / 2))).join("") + "…" : row.id.slice(-6);
  return labels[row.type] + " · " + hint;
}

export type NavigationPage = {
  id: string;
  path: string;
  title: string;
  category: string;
  summary?: string;
  core?: boolean;
  pinned?: boolean;
  confirmed?: boolean;
  usage?: number;
};

export function memoryNavigation(row: MemoryRecord, usage: number, title?: string): NavigationPage {
  return {
    id: row.id,
    path: row.path,
    category: "memories",
    title: memoryTitle(row, title),
    summary: purposes[row.type],
    core: row.core,
    confirmed: row.confirmed,
    pinned: !!row.locked && row.core,
    usage,
  };
}

const markdown = (value: string) =>
  value
    .replace(/[\r\n]+/gu, " ")
    .replace(/[\\<>&[\]()*_`]/gu, "\\$&")
    .replaceAll("|", "｜");
export const navigationPriority = (a: NavigationPage, b: NavigationPage) =>
  Number(!!b.pinned) - Number(!!a.pinned) ||
  Number(!!b.confirmed) - Number(!!a.confirmed) ||
  (b.usage ?? 0) - (a.usage ?? 0) ||
  a.id.localeCompare(b.id);

/** Both projections start from the same verified, single-collection inventory. No filesystem discovery here. */
export function navigationProjection(pages: readonly NavigationPage[]) {
  const visible = pages.filter((page) =>
    safeEvidenceText([page.path, page.title, page.summary, page.category].join("\n")),
  );
  const sorted = [...visible].sort(navigationPriority);
  const seen = new Set<string>();
  const entries = sorted.filter(({ id }) => !seen.has(id) && seen.add(id));
  const categories = [...new Set(entries.map((page) => page.category))].sort();
  const groups = categories.map((category) => {
    const links = entries
      .filter((page) => page.category === category)
      .map((page) => "- [[" + page.path + "|" + markdown(page.title) + "]]");
    return "## " + markdown(category) + "\n\n" + links.join("\n");
  });
  const index = "## 从哪里开始\n\n先阅读主题目录，再打开结论所引的准确来源修订。\n\n" + groups.join("\n\n");
  const short = entries.filter((page) => page.core);
  const heading = "# 核心记忆\n\n";
  const line = (page: NavigationPage, compact: boolean) => {
    const relative = page.path.replace(/^.*?\/wiki-[a-f0-9]{24}\//u, "");
    const url = relative
      .split("/")
      .map((part) => encodeURIComponent(part).replaceAll("(", "%28").replaceAll(")", "%29"))
      .join("/");
    const summary = compact
      ? Array.from(page.summary ?? page.category)
          .slice(0, 8)
          .join("")
      : (page.summary ?? page.category);
    return "- [" + markdown(page.title) + "](" + url + ") · " + markdown(summary) + " <!-- " + page.id + " -->\n";
  };
  const compact =
    2 + short.length >= 160 ||
    Buffer.byteLength(heading) + short.reduce((bytes, page) => bytes + Buffer.byteLength(line(page, false)), 0) >=
      20_000;
  let core = heading;
  let bytes = Buffer.byteLength(core);
  const included: NavigationPage[] = [];
  for (const page of short) {
    const row = line(page, compact);
    const size = Buffer.byteLength(row);
    if (included.length >= 198 || bytes + size > 25_000) continue;
    bytes += size;
    core += row;
    included.push(page);
  }
  return {
    index,
    links: entries.map((page) => page.id),
    core,
    compact,
    included,
    omitted: short.length - included.length,
  };
}

export function isCoreIndex(path: string, root: string) {
  return path.startsWith(root + "/") && /^wiki-[a-f0-9]{24}\/MEMORY\.md$/.test(path.slice(root.length + 1));
}

export function pruneCoreReferences(text: string, denied: ReadonlySet<string>) {
  return text
    .split(/(?<=\n)/u)
    .filter((line) => {
      const id = /<!-- (mem-[a-z0-9-]+) -->[\t ]*\r?\n?$/u.exec(line)?.[1];
      return !id || !denied.has(id);
    })
    .join("");
}

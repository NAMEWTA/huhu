import { isKnowledgeWikiPath, KNOWLEDGE_ROOTS } from "@huhu/contracts";

// Wiki 编译器允许编辑集合首页和分类页。规范、使用说明、受管记忆和普通同名目录不参与交接。
export function isWikiDraftPage(path: string): boolean {
  if (!isKnowledgeWikiPath(path)) return false;
  const relative = path.slice(KNOWLEDGE_ROOTS.wiki.length + 1);
  const [collection, category, name, ...rest] = relative.split("/");
  if (!collection || !/^wiki-[a-f0-9]{24}$/.test(collection) || rest.length) return false;
  if (!category || (name && !["entities", "topics", "relations", "metrics", "open_questions"].includes(category)))
    return false;
  const filename = name ?? category;
  return /\.md$/i.test(filename) && !/^(?:mem-|(?:MEMORY|USAGE|_schema)\.md$)/i.test(filename);
}

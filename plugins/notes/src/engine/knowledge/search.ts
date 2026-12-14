import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import { KNOWLEDGE_LIMITS, type KnowledgeReadItem } from "@huhu/contracts";
import { KnowledgeLexicalIndex, knowledgeTerms, tokenize } from "@huhu/vault";
import { safeKnowledgeText } from "./memory.js";

export type SearchDocument = {
  item: KnowledgeReadItem & Pick<KnowledgeCapabilityOutput<"knowledge.search">["hits"][number], "sourcePassages">;
  body: string;
  tags: string;
  aliases?: readonly string[];
  links?: readonly string[];
  preferred?: boolean;
};

const SELECTION_WINDOW = 200;
const MAX_LEXICAL_BYTES = 32 * 1024 * 1024;

function snippet(body: string, query: string, relaxed: boolean) {
  const q = knowledgeTerms(query);
  const words = tokenize(q);
  let position = 0;
  const line = body.split(/(?<=\n)/).find((line) => {
    const value = knowledgeTerms(line);
    if (value.includes(q) || (relaxed ? words.some((term) => value.includes(term)) : words.length && words.every((term) => value.includes(term)))) return true;
    position += line.length;
    return false;
  });
  const quoted = line && line.toLowerCase().indexOf(query.toLowerCase());
  const point = line ? position + Math.max(0, quoted || 0) : 0;
  const start = Math.max(0, point - 60);
  return body.slice(start, point + 180).replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/gu, "");
}

function identity(row: SearchDocument, enumerate: boolean) {
  const { item } = row;
  if (enumerate || !item.rootEvidenceIds.length || item.trust.epistemic === "disputed" || item.evidence.some(({ relation }) => relation === "contradicts")) return item.ref;
  return JSON.stringify([Object.entries(item.applicability.scope).sort(), [...new Set(item.rootEvidenceIds)].sort()]);
}

export function rankKnowledge(documents: readonly SearchDocument[], query: string, enumerate: boolean, deadline: number, auto = false) {
  const index = new KnowledgeLexicalIndex();
  const rows = new Map<string, SearchDocument>();
  const exact = new Set<string>();
  const term = knowledgeTerms(query);
  let bytes = 0;
  let partial = false;
  try {
    for (const row of documents) {
      const { item, body, tags, aliases = [] } = row;
      if (rows.has(item.ref)) continue;
      bytes += Buffer.byteLength(body);
      if (bytes > MAX_LEXICAL_BYTES || performance.now() >= deadline) {
        partial = true;
        break;
      }
      rows.set(item.ref, row);
      const path = item.path ?? item.ref;
      if (enumerate || [item.id, path, item.title, ...aliases].some((label) => knowledgeTerms(label) === term)) exact.add(item.ref);
      if (!enumerate) index.add({ path, id: item.ref, body, kind: item.corpus, tags, title: item.title });
    }
    const fts = enumerate ? { hits: [], relaxed: false } : index.search(query, rows.size);
    const scores = new Map(fts.hits.map((hit) => [hit.id!, hit.score] as const));
    const candidates = [...new Set([...exact, ...scores.keys()])].map((ref) => ({
      row: rows.get(ref)!,
      exact: exact.has(ref),
      score: scores.get(ref) ?? 0,
    }));
    const compare = (a: typeof candidates[number], b: typeof candidates[number]) =>
      Number(b.exact) - Number(a.exact) || (enumerate ? 0 : Number(!!b.row.preferred) - Number(!!a.row.preferred) || b.score - a.score) ||
      a.row.item.id.localeCompare(b.row.item.id);
    candidates.sort(compare);
    // Rerank only the best matches, never truncate the explicit browsing tail.
    if (auto && !enumerate) {
      const head = candidates.slice(0, SELECTION_WINDOW);
      for (const hit of head) {
        const { item, links = [], body } = hit.row;
        if ([item.title, body.slice(0, 120), ...links].some((value) => knowledgeTerms(value).includes(term))) hit.score *= 1.1;
      }
      candidates.splice(0, head.length, ...head.sort(compare));
    }
    const seen = new Set<string>();
    const hits = candidates.flatMap(({ row, exact }) => {
      const root = identity(row, enumerate);
      if (seen.has(root)) return [];
      const { item, body } = row;
      const source = snippet(body, query, fts.relaxed);
      if (!safeKnowledgeText(source)) return [];
      seen.add(root);
      const lanes: ("exact" | "fts")[] = [];
      if (exact) lanes.push("exact");
      if (scores.has(item.ref)) lanes.push("fts");
      return [{ item, snippet: source.slice(0, Math.min(320, KNOWLEDGE_LIMITS.responseChars)), lanes }];
    });
    return { partial, relaxed: fts.relaxed, hits };
  } finally {
    index.close();
  }
}

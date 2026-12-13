import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import { KNOWLEDGE_LIMITS, type KnowledgeReadItem } from "@huhu/contracts";
import { fuseKnowledgeRanks, KnowledgeLexicalIndex, knowledgeTerms, tokenize } from "@huhu/vault";
import { safeKnowledgeText } from "./memory.js";

export type SearchDocument = {
  item: KnowledgeReadItem & Pick<KnowledgeCapabilityOutput<"knowledge.search">["hits"][number], "sourcePassages">;
  body: string;
  tags: string;
};

const MAX_RESULTS = 500;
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
  return body.slice(Math.max(0, point - 60), point + 180);
}

export function rankKnowledge(documents: readonly SearchDocument[], query: string, listAll: boolean, deadline: number) {
  const index = new KnowledgeLexicalIndex();
  const map = new Map<string, SearchDocument>();
  const exact: string[] = [];
  let bytes = 0;
  let partial = false;
  try {
    for (const row of documents) {
      const { item, body, tags } = row;
      const path = item.path ?? item.ref;
      bytes += Buffer.byteLength(body);
      map.set(item.ref, row);
      if (listAll || path === query) exact.push(item.ref);
      if (bytes > MAX_LEXICAL_BYTES || performance.now() >= deadline) {
        partial = true;
        continue;
      }
      if (!listAll) index.add({ path, id: item.ref, body, kind: item.corpus, tags, title: item.title });
    }
    const fts = listAll ? { hits: [], relaxed: false } : index.search(query, MAX_RESULTS + 1);
    if (fts.hits.length > MAX_RESULTS) partial = true;
    const ftsKeys = fts.hits.slice(0, MAX_RESULTS).map(({ id }) => id!);
    const selected = fuseKnowledgeRanks({ exact, fts: ftsKeys }, (key) => {
      const { item } = map.get(key)!;
      return !listAll && item.rootEvidenceIds.length ? [...item.rootEvidenceIds].sort().join(",") : item.id;
    });
    return {
      partial,
      relaxed: fts.relaxed,
      hits: selected.flatMap(({ key, lanes }) => {
        const { item, body } = map.get(key)!;
        const source = snippet(body, query, fts.relaxed);
        if (!safeKnowledgeText(source)) return [];
        return [{ item, snippet: source.slice(0, Math.min(320, KNOWLEDGE_LIMITS.responseChars)), lanes }];
      }),
    };
  } finally {
    index.close();
  }
}

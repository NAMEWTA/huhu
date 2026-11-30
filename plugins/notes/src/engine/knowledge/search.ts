import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import { KNOWLEDGE_LIMITS, type KnowledgeReadItem } from "@huhu/contracts";
import { fuseKnowledgeRanks, KnowledgeLexicalIndex, knowledgeTerms, tokenize, type KnowledgeMatch } from "@huhu/vault";
import { safeKnowledgeText } from "./memory.js";

export type SearchDocument = {
  item: KnowledgeReadItem & Pick<KnowledgeCapabilityOutput<"knowledge.search">["hits"][number], "sourcePassages">;
  body: string;
  tags: string;
  canEmbed: boolean;
  canQueryModel: boolean;
};

const MAX_RESULTS = 500;
const MAX_LEXICAL_BYTES = 32 * 1024 * 1024;

export function vectorKeys(documents: readonly SearchDocument[]) {
  return new Set(documents.filter((row) => row.canEmbed && row.canQueryModel).map(({ item }) => item.ref));
}

function snippet(body: string, query: string, offset: number | undefined, relaxed: boolean) {
  const q = knowledgeTerms(query);
  const words = tokenize(q);
  const text = offset === undefined ? body : body.slice(offset, offset + 1200);
  let position = 0;
  const line = text.split(/(?<=\n)/).find((line) => {
    const value = knowledgeTerms(line);
    if (value.includes(q) || (relaxed ? words.some((term) => value.includes(term)) : words.length && words.every((term) => value.includes(term)))) return true;
    position += line.length;
    return false;
  });
  const quoted = line && line.toLowerCase().indexOf(query.toLowerCase());
  const point = line ? position + Math.max(0, quoted || 0) : 0;
  return body.slice(Math.max(offset ?? 0, (offset ?? 0) + point - 60), (offset ?? 0) + point + 180);
}

export function rankKnowledge(documents: readonly SearchDocument[], query: string, listAll: boolean, vector: readonly KnowledgeMatch[], deadline: number) {
  const index = new KnowledgeLexicalIndex();
  const map = new Map<string, SearchDocument>();
  const exact: KnowledgeMatch[] = [];
  let bytes = 0;
  let partial = false;
  try {
    for (const row of documents) {
      const { item, body, tags } = row;
      const path = item.path ?? item.ref;
      bytes += Buffer.byteLength(body);
      map.set(item.ref, row);
      if (listAll || path === query) exact.push({ key: item.ref });
      if (bytes > MAX_LEXICAL_BYTES || performance.now() >= deadline) {
        partial = true;
        continue;
      }
      if (!listAll) index.add({ path, id: item.ref, body, kind: item.corpus, tags, title: item.title });
    }
    const fts = listAll ? { hits: [], relaxed: false } : index.search(query, MAX_RESULTS);
    const selected = fuseKnowledgeRanks(
      {
        exact,
        fts: fts.hits.map(({ id }) => ({ key: id! })),
        vector: vector.filter(({ key }) => map.has(key)),
      },
      (key) => {
        const { item } = map.get(key)!;
        return !listAll && item.rootEvidenceIds.length ? [...item.rootEvidenceIds].sort().join(",") : item.id;
      },
    );
    return {
      partial,
      relaxed: fts.relaxed,
      hits: selected.flatMap(({ key, lanes, offset }) => {
        const { item, body } = map.get(key)!;
        const source = snippet(body, query, lanes.some((lane) => lane !== "vector") ? undefined : offset, fts.relaxed);
        if (!safeKnowledgeText(source)) return [];
        return [{ item, snippet: source.slice(0, Math.min(320, KNOWLEDGE_LIMITS.responseChars)), lanes }];
      }),
    };
  } finally {
    index.close();
  }
}

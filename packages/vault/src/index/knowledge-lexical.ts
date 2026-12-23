import { SearchIndex, tokenize, type SearchDoc } from "./search.js";
import dictionary from "./knowledge-dictionary.cjs";

function loadTerms() {
  const { TSCharacters, TSPhrases } = dictionary();
  const substitutions = new Map<string, string>(Object.entries({ ...TSCharacters, ...TSPhrases }));
  const longest = Math.max(...Object.keys(TSPhrases).map((text) => text.length));
  return { substitutions, longest };
}

let terms: ReturnType<typeof loadTerms> | undefined;
const han = /\p{Script=Han}/u;

export function knowledgeTerms(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\p{Script=Han}+/gu, (run) => {
      const { substitutions, longest } = (terms ??= loadTerms());
      let normalized = "";
      for (let start = 0; start < run.length;) {
        let end = Math.min(run.length, start + longest);
        while (end > start + 1 && !substitutions.has(run.slice(start, end))) end--;
        const word = run.slice(start, end);
        normalized += substitutions.get(word) ?? word;
        start = end;
      }
      return normalized;
    });
}

function tokens(text: string) {
  return [...new Set(tokenize(knowledgeTerms(text)))].slice(0, 128);
}

function indexTokens(text: string) {
  const normalized = knowledgeTerms(text);
  // A query for one Han character has no bigram. Keep both representations in the index.
  return [...tokenize(normalized), ...[...normalized].filter((character) => han.test(character))];
}

export class KnowledgeLexicalIndex {
  private readonly index = new SearchIndex({ index: indexTokens, query: tokens });

  add(doc: SearchDoc) {
    this.index.upsert(doc);
  }
  removePath(path: string) {
    this.index.removePath(path);
  }
  close() {
    this.index.close();
  }
  get storageBytes() {
    return this.index.storageBytes;
  }

  search(query: string, limit: number) {
    const strict = this.index.query(query, { limit });
    const terms = new Set(tokens(query));
    if (strict.length || terms.size < 3 || terms.size > 8) return { hits: strict, relaxed: false };
    return { hits: this.index.query(query, { limit, relaxed: true }), relaxed: true };
  }
}

type KnowledgeLane = "exact" | "fts";
type FusedKnowledgeMatch = { key: string; lanes: KnowledgeLane[] };

/** Each lane assigns one rank per revision, and each root occupies one result slot. */
export function fuseKnowledgeRanks(
  lanes: Record<KnowledgeLane, readonly string[]>,
  root: (key: string) => string,
): FusedKnowledgeMatch[] {
  const candidates = new Map<string, FusedKnowledgeMatch & { score: number }>();
  const weights = { exact: 2, fts: 1 };
  for (const lane of ["exact", "fts"] as const) {
    const used = new Set<string>();
    for (const key of lanes[lane]) {
      if (used.has(key)) continue;
      used.add(key);
      const match = candidates.get(key) ?? { key, lanes: [], score: 0 };
      match.score += weights[lane] / (60 + used.size);
      match.lanes.push(lane);
      candidates.set(key, match);
    }
  }
  const roots = new Set<string>();
  return [...candidates.values()]
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
    .flatMap(({ score: _score, ...match }) => {
      const key = root(match.key);
      if (roots.has(key)) return [];
      roots.add(key);
      return [match];
    });
}

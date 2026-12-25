type WikiLinkRanker = Pick<typeof import('./wiki-link-ranking'), 'filterPages' | 'filterHeadings'>;

type RankResult = { ok: true; ranker: WikiLinkRanker } | { ok: false; cause: unknown };
export type WikiLinkRankDemand = (query: string) => Promise<RankResult> | null;

/** An empty picker never imports search. Every ranked picker shares the same production index/cache. */
export function makeWikiLinkRankDemand(
  load: () => Promise<WikiLinkRanker> = () => import('./wiki-link-ranking'),
): WikiLinkRankDemand {
  let pending: Promise<RankResult> | null = null;
  return (query) => {
    if (query === '') return null;
    if (!pending) {
      const attempt: Promise<RankResult> = Promise.resolve()
        .then(load)
        .then<RankResult, RankResult>(
          (ranker) => ({ ok: true, ranker }),
          (cause: unknown) => {
            if (pending === attempt) pending = null;
            return { ok: false, cause };
          },
        );
      pending = attempt;
    }
    return pending;
  };
}

export const requestWikiLinkRank = makeWikiLinkRankDemand();

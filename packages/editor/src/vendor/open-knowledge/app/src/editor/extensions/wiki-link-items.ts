import type { HeadingEntry } from '@inkeep/open-knowledge-core/utils/slug';
import {
  anchorSuggestionItems,
  defaultWikiLinkHeadings,
  defaultWikiLinkPages,
  EMPTY_WIKI_LINK_CONTEXT,
  pageSuggestionItems,
  parseQuery,
  type PageItem,
  type WikiLinkContext,
  type WikiLinkSuggestionItem,
} from './wiki-link-defaults';
import { requestWikiLinkRank, type WikiLinkRankDemand } from './wiki-link-rank-demand';

interface WikiLinkSource {
  pages: (signal: AbortSignal) => Promise<PageItem[]>;
  context: (signal: AbortSignal) => Promise<WikiLinkContext>;
  headings: (target: string, signal: AbortSignal) => Promise<HeadingEntry[]>;
}
interface HeadingRequest {
  ready: boolean;
  error: string | null;
  promise: Promise<HeadingEntry[]>;
}
function newSession() {
  return {
    controller: new AbortController(),
    pages: [] as PageItem[],
    context: EMPTY_WIKI_LINK_CONTEXT,
    pageError: null as string | null,
    pagesReady: false,
    pageRequest: null as Promise<void> | null,
    headings: new Map<string, HeadingRequest>(),
  };
}

/** The UI may exit or change its target while either the local search chunk or an RPC is pending. */
export function createWikiLinkItems(
  source: WikiLinkSource,
  demand: WikiLinkRankDemand = requestWikiLinkRank,
) {
  let session = newSession();
  let current = 0;
  let published: WikiLinkSuggestionItem[] | null = null;
  let rankError: string | null = null;

  function loadPages(owner: typeof session) {
    if (!owner.pageRequest) {
      const { signal } = owner.controller;
      owner.pageRequest = Promise.allSettled([source.pages(signal), source.context(signal)]).then(
        ([pages, context]) => {
          if (signal.aborted) return;
          if (pages.status === 'fulfilled') owner.pages = pages.value;
          else {
            console.error('[wiki-link-suggestion] Failed to fetch pages:', pages.reason);
            owner.pageError =
              'Failed to load pages. Press Escape and type [[ again to retry, or continue typing to insert an unresolved link.';
          }
          if (context.status === 'fulfilled') owner.context = context.value;
          else console.warn('[wiki-link-suggestion] link context load rejected:', context.reason);
          owner.pagesReady = true;
        },
      );
    }
    return owner.pageRequest;
  }
  function loadHeadings(owner: typeof session, target: string) {
    const existing = owner.headings.get(target);
    if (existing) return existing.promise;
    const entry: HeadingRequest = {
      ready: false,
      error: null,
      promise: source.headings(target, owner.controller.signal).then(
        (headings) => {
          entry.ready = true;
          return headings;
        },
        (error: unknown) => {
          if (owner.controller.signal.aborted) return [];
          console.error('[wiki-link-suggestion] Failed to fetch headings:', error);
          entry.ready = true;
          entry.error = `Failed to load headings for ${target}. Press Escape and type [[ again to retry.`;
          return [];
        },
      ),
    };
    owner.headings.set(target, entry);
    return entry.promise;
  }

  return {
    async getItems(query: string): Promise<WikiLinkSuggestionItem[]> {
      const request = ++current;
      const owner = session;
      const { mode, pageTarget, anchorQuery } = parseQuery(query);
      published = null;
      rankError = null;
      let error: string | null = null;
      let items: WikiLinkSuggestionItem[];
      if (mode === 'anchor') {
        const [rank, headings] = await Promise.all([
          demand(anchorQuery),
          loadHeadings(owner, pageTarget),
        ]);
        if (owner !== session) return [];
        if (rank && !rank.ok) {
          error =
            'Heading search unavailable. Continue typing or press Escape and type [[ again to retry.';
          items = [];
        } else {
          items = anchorSuggestionItems(
            pageTarget,
            rank
              ? rank.ranker.filterHeadings(headings, anchorQuery)
              : defaultWikiLinkHeadings(headings),
          );
        }
      } else {
        const [rank] = await Promise.all([demand(query), loadPages(owner)]);
        if (owner !== session) return [];
        if (rank && !rank.ok) {
          error =
            'Page search unavailable. Continue typing to insert an unresolved link, or press Escape and type [[ again to retry.';
          items = pageSuggestionItems([], query);
        } else {
          items = pageSuggestionItems(
            rank
              ? rank.ranker.filterPages(owner.pages, query, owner.context)
              : defaultWikiLinkPages(owner.pages, owner.context),
            query,
          );
        }
      }
      if (request === current) {
        published = items;
        rankError = error;
      }
      return items;
    },
    status(query: string) {
      const { mode, pageTarget } = parseQuery(query);
      const entry = session.headings.get(pageTarget);
      const loading =
        published === null || (mode === 'anchor' ? !entry?.ready : !session.pagesReady);
      return {
        loading,
        error: rankError ?? (mode === 'anchor' ? (entry?.error ?? null) : session.pageError),
      };
    },
    accepts: (items: WikiLinkSuggestionItem[]) => published === items,
    reset() {
      current++;
      session.controller.abort();
      session = newSession();
      published = null;
      rankError = null;
    },
  };
}

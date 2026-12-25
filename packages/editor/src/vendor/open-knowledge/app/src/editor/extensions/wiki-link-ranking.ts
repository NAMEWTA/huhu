import {
  createWorkspaceSearchCorpus,
  createWorkspaceSearchDocument,
  MAX_WORKSPACE_SEARCH_LIMIT,
  searchWorkspaceCorpus,
  type WorkspaceSearchCorpus,
  type WorkspaceSearchKind,
} from '@inkeep/open-knowledge-core/search/workspace-search';
import type { HeadingEntry } from '@inkeep/open-knowledge-core/utils/slug';
import {
  anchorSuggestionItems,
  autocompleteBoost,
  defaultWikiLinkHeadings,
  defaultWikiLinkPages,
  EMPTY_WIKI_LINK_CONTEXT,
  MAX_ITEMS,
  pageSuggestionItems,
  type PageItem,
  type WikiLinkContext,
  type WikiLinkSuggestionItem,
} from './wiki-link-defaults';

interface SuggestionSearchCorpus<T> {
  fingerprint: string;
  byId: ReadonlyMap<string, T>;
  corpus: WorkspaceSearchCorpus;
}

const PAGE_SEARCH_CORPUS_CACHE_SLOTS = 2;
const cachedPageSearchCorpora = new Map<string, SuggestionSearchCorpus<PageItem>>();
let cachedHeadingSearchCorpus: SuggestionSearchCorpus<HeadingEntry> | null = null;

export function filterPages(
  pages: PageItem[],
  query: string,
  context: WikiLinkContext = EMPTY_WIKI_LINK_CONTEXT,
): PageItem[] {
  if (!query) return defaultWikiLinkPages(pages, context);
  const searchCorpus = getCachedPageSearchCorpus(pages);
  return searchWorkspaceCorpus(searchCorpus.corpus, query, {
    intent: 'autocomplete',
    scopes: ['page', 'folder', 'file'],
    limit: MAX_WORKSPACE_SEARCH_LIMIT,
  })
    .map((result) => ({
      result,
      adjusted: result.score + autocompleteBoost(result.document.path, context),
    }))
    .sort(
      (a, b) =>
        b.adjusted - a.adjusted || a.result.document.path.localeCompare(b.result.document.path),
    )
    .slice(0, MAX_ITEMS)
    .map((entry) => searchCorpus.byId.get(entry.result.document.id))
    .filter((page) => !!page);
}

function pageSearchKind(item: PageItem): WorkspaceSearchKind {
  if (item.kind === 'folder') return 'folder';
  if (item.kind === 'asset') return 'file';
  return 'page';
}

function getCachedPageSearchCorpus(pages: readonly PageItem[]): SuggestionSearchCorpus<PageItem> {
  const fingerprint = pages
    .map((page) => `${page.kind ?? 'page'}\u0000${page.docName}\u0000${page.title}`)
    .join('\u0001');
  const cached = cachedPageSearchCorpora.get(fingerprint);
  if (cached) {
    cachedPageSearchCorpora.delete(fingerprint);
    cachedPageSearchCorpora.set(fingerprint, cached);
    return cached;
  }
  const built: SuggestionSearchCorpus<PageItem> = {
    fingerprint,
    byId: new Map(pages.map((page) => [`${pageSearchKind(page)}:${page.docName}`, page])),
    corpus: createWorkspaceSearchCorpus(
      pages.map((page) =>
        createWorkspaceSearchDocument({
          kind: pageSearchKind(page),
          path: page.docName,
          title: page.title,
        }),
      ),
    ),
  };
  cachedPageSearchCorpora.set(fingerprint, built);
  while (cachedPageSearchCorpora.size > PAGE_SEARCH_CORPUS_CACHE_SLOTS) {
    const oldest = cachedPageSearchCorpora.keys().next().value;
    if (oldest === undefined) break;
    cachedPageSearchCorpora.delete(oldest);
  }
  return built;
}

function getCachedHeadingSearchCorpus(
  headings: readonly HeadingEntry[],
): SuggestionSearchCorpus<HeadingEntry> {
  const fingerprint = headings
    .map((heading) => `${heading.slug}\u0000${heading.level}\u0000${heading.text}`)
    .join('\u0001');
  if (cachedHeadingSearchCorpus?.fingerprint === fingerprint) return cachedHeadingSearchCorpus;
  cachedHeadingSearchCorpus = {
    fingerprint,
    byId: new Map(headings.map((heading) => [`page:${heading.slug}`, heading])),
    corpus: createWorkspaceSearchCorpus(
      headings.map((heading) =>
        createWorkspaceSearchDocument({
          kind: 'page',
          path: heading.slug,
          title: heading.text,
        }),
      ),
    ),
  };
  return cachedHeadingSearchCorpus;
}

export function filterHeadings(headings: HeadingEntry[], anchorQuery: string): HeadingEntry[] {
  if (!anchorQuery) return defaultWikiLinkHeadings(headings);
  const searchCorpus = getCachedHeadingSearchCorpus(headings);
  return searchWorkspaceCorpus(searchCorpus.corpus, anchorQuery, {
    intent: 'autocomplete',
    limit: MAX_ITEMS,
  })
    .map((result) => searchCorpus.byId.get(result.document.id))
    .filter((heading) => !!heading);
}

export function buildSuggestionItems(
  pages: PageItem[],
  query: string,
  context: WikiLinkContext = EMPTY_WIKI_LINK_CONTEXT,
): WikiLinkSuggestionItem[] {
  return pageSuggestionItems(filterPages(pages, query, context), query);
}

export function buildAnchorItems(
  docName: string,
  headings: HeadingEntry[],
  anchorQuery: string,
): WikiLinkSuggestionItem[] {
  return anchorSuggestionItems(docName, filterHeadings(headings, anchorQuery));
}

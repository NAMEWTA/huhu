import type { HeadingEntry } from '@inkeep/open-knowledge-core/utils/slug';
import { buildUnresolvedWikiLinkAttrs } from './wiki-link-helpers';

export interface PageItem {
  kind?: 'page' | 'asset' | 'folder';
  docName: string;
  title: string;
}

export type WikiLinkSuggestionItem =
  | { kind: 'page'; docName: string; title: string }
  | { kind: 'asset'; target: string; path: string; title: string }
  | { kind: 'create'; docName: string; title: string; actionLabel: string }
  | { kind: 'anchor'; docName: string; level: number; text: string; slug: string };

interface ParsedQuery {
  mode: 'page' | 'anchor';
  pageTarget: string;
  anchorQuery: string;
}

export const MAX_ITEMS = 8;

export interface WikiLinkContext {
  currentDocName: string | null;
  connectedDocNames: ReadonlySet<string>;
}

export const EMPTY_WIKI_LINK_CONTEXT: WikiLinkContext = {
  currentDocName: null,
  connectedDocNames: new Set(),
};

const SKILL_FOLDER_SEGMENTS: ReadonlySet<string> = new Set(['.agents', '.claude', '.cursor']);

const SKILL_FOLDER_PENALTY = 200;
const LINK_GRAPH_BOOST = 100;
const CURRENT_PAGE_BOOST = 50;

export function isSkillFolderDoc(docName: string): boolean {
  return docName.split('/').some((segment) => SKILL_FOLDER_SEGMENTS.has(segment));
}

export function autocompleteBoost(docName: string, context: WikiLinkContext): number {
  let boost = 0;
  if (isSkillFolderDoc(docName)) boost -= SKILL_FOLDER_PENALTY;
  if (context.currentDocName !== null && docName === context.currentDocName) {
    boost += CURRENT_PAGE_BOOST;
  } else if (context.connectedDocNames.has(docName)) {
    boost += LINK_GRAPH_BOOST;
  }
  return boost;
}

export function parseQuery(query: string): ParsedQuery {
  const hashIdx = query.indexOf('#');
  if (hashIdx > 0) {
    return {
      mode: 'anchor',
      pageTarget: query.slice(0, hashIdx),
      anchorQuery: query.slice(hashIdx + 1),
    };
  }
  return { mode: 'page', pageTarget: '', anchorQuery: '' };
}

export function defaultWikiLinkPages(
  pages: PageItem[],
  context: WikiLinkContext = EMPTY_WIKI_LINK_CONTEXT,
): PageItem[] {
  return pages
    .map((page, index) => ({ page, index, boost: autocompleteBoost(page.docName, context) }))
    .sort((a, b) => b.boost - a.boost || a.index - b.index)
    .slice(0, MAX_ITEMS)
    .map((entry) => entry.page);
}

export function defaultWikiLinkHeadings(headings: HeadingEntry[]): HeadingEntry[] {
  return headings.slice(0, MAX_ITEMS);
}

export function pageSuggestionItems(ranked: PageItem[], query: string): WikiLinkSuggestionItem[] {
  const filtered = ranked.filter((item) => item.kind !== 'folder');
  if (filtered.length > 0) {
    return filtered.map((item) =>
      item.kind === 'asset'
        ? {
            kind: 'asset',
            target: item.docName,
            path: item.docName.replace(/^\//, ''),
            title: item.title,
          }
        : { kind: 'page', docName: item.docName, title: item.title },
    );
  }

  const attrs = buildUnresolvedWikiLinkAttrs(query);
  if (!attrs) return [];

  return [
    {
      kind: 'create',
      docName: attrs.target,
      title: query.trim(),
      actionLabel: `Insert unresolved link "${query.trim()}"`,
    },
  ];
}

export function anchorSuggestionItems(
  docName: string,
  ranked: HeadingEntry[],
): WikiLinkSuggestionItem[] {
  return ranked.map((h) => ({
    kind: 'anchor',
    docName,
    level: h.level,
    text: h.text,
    slug: h.slug,
  }));
}

export function computeFallbackAttrs(
  query: string,
): { target: string; alias: string | null; anchor: string | null } | null {
  const { mode, pageTarget, anchorQuery } = parseQuery(query);
  if (mode === 'anchor' && pageTarget) {
    return { target: pageTarget, alias: null, anchor: anchorQuery.trim() || null };
  }
  return buildUnresolvedWikiLinkAttrs(query);
}

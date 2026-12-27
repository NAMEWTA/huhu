import { closeCompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { markdownLanguage } from '@codemirror/lang-markdown';
import { Compartment, type Extension, Facet, RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';
import type { HeadingEntry } from '@inkeep/open-knowledge-core/utils/slug';
import {
  buildPagesByBasenameIndex,
  buildPagesBySlugIndex,
  buildWikiLinkAssetTargetKeys,
  isResolvedWikiLinkTarget,
  resolveWikiLinkTarget,
  resolveWikiLinkTargetDocName,
  type WikiLinkLookupIndex,
} from '@inkeep/open-knowledge-core/utils/wiki-link-resolve';
import { openExternalUrl } from '@/lib/external-link';
import { okFetch } from '@/lib/ok-fetch';
import { hashFromAssetPath, hashFromDocName } from '../../lib/doc-hash';
import { resolveWikiLinkAssetTarget, toWikiLinkSlug } from '../extensions/wiki-link-helpers';
import { fetchHeadings, fetchPages, loadWikiLinkContext } from '../extensions/wiki-link-data';
import { defaultWikiLinkHeadings, defaultWikiLinkPages, type PageItem, type WikiLinkContext } from '../extensions/wiki-link-defaults';
import { requestWikiLinkRank } from '../extensions/wiki-link-rank-demand';
import { openHashHrefInNewTab, shouldOpenInNewTab } from '../internal-link-helpers';
import {
  isLinkValidationVisible,
  subscribeToLinkValidationPolicy,
} from '../link-validation-policy';

const PAGES_CACHE_TTL_MS = 5_000;

function createSourceScope(transport: typeof fetch) {
  const controller = new AbortController();
  const request: typeof fetch = (input, init) =>
    transport(input, { ...init, signal: controller.signal });
  return {
    controller,
    request,
    pages: null as PageItem[] | null,
    pending: null as Promise<PageItem[]> | null,
    pagesTime: 0,
    knownTargets: null as Set<string> | null,
    lookup: null as WikiLinkLookupIndex | null,
    headings: new Map<string, { headings: HeadingEntry[]; time: number }>(),
    contexts: new Map<string, { context: WikiLinkContext; time: number }>(),
  };
}
type SourceScope = ReturnType<typeof createSourceScope>;

// Standalone CodeMirror callers use OK. A hosted view has no transport while parked.
const standalone = createSourceScope(okFetch);
const sourceScope = Facet.define<SourceScope | null, SourceScope | null>({
  combine: ([scope = standalone]) => scope,
});
const host = new Compartment();
export const hostedWikiLinks = host.of(sourceScope.of(null));

export function setWikiLinkHost(view: EditorView, request: typeof fetch | null) {
  const previous = view.state.facet(sourceScope);
  if (previous && previous !== standalone) {
    previous.controller.abort();
    closeCompletion(view);
  }
  const scope = request ? createSourceScope(request) : null;
  view.dispatch({ effects: host.reconfigure(sourceScope.of(scope)) });
}

const resolvedSourceTargets = new WeakMap<WikiLinkLookupIndex, Map<string, boolean>>();

const EMPTY_WIKI_LINK_LOOKUP: WikiLinkLookupIndex = {
  pages: new Set(),
  pagesBySlug: new Map(),
  pagesByBasename: new Map(),
  assetPaths: new Set(),
};
async function getWikiLinkContext(scope: SourceScope, docName: string | null): Promise<WikiLinkContext> {
  if (!docName) return loadWikiLinkContext(null, scope.request);
  const now = Date.now();
  const cached = scope.contexts.get(docName);
  if (cached !== undefined && now - cached.time < PAGES_CACHE_TTL_MS) return cached.context;
  const context = await loadWikiLinkContext(docName, scope.request);
  scope.contexts.set(docName, { context, time: now });
  return context;
}

async function getPages(scope: SourceScope): Promise<PageItem[]> {
  const now = Date.now();
  if (scope.pages && now - scope.pagesTime < PAGES_CACHE_TTL_MS) return scope.pages;
  if (scope.pending) return scope.pending;
  scope.pending = fetchPages({ includeFolders: true }, scope.request);
  try {
    const pages = await scope.pending;
    scope.controller.signal.throwIfAborted();
    scope.pages = pages;
    scope.pagesTime = now;
    scope.knownTargets = buildKnownWikilinkTargetSet(pages);
    scope.lookup = buildSourceWikiLinkLookup(pages);
    return pages;
  } finally {
    scope.pending = null;
  }
}

async function getHeadings(scope: SourceScope, docName: string): Promise<HeadingEntry[]> {
  const now = Date.now();
  const cached = scope.headings.get(docName);
  if (cached !== undefined && now - cached.time < PAGES_CACHE_TTL_MS) {
    return cached.headings;
  }
  try {
    const h = await fetchHeadings(docName, scope.request);
    scope.headings.set(docName, { headings: h, time: now });
    return h;
  } catch (err) {
    if (scope.controller.signal.aborted) return [];
    console.warn('[wiki-link-source] /api/page-headings fetch failed:', err);
    scope.headings.set(docName, { headings: [], time: now });
    return [];
  }
}

const WIKI_LINK_RE = /\[\[[^\]]*?\]\]/g;
const wikiLinkMark = Decoration.mark({ class: 'cm-wiki-link' });
const wikiLinkBrokenMark = Decoration.mark({
  class: 'cm-wiki-link cm-wiki-link-broken',
});

export function buildKnownWikilinkTargetSet(pages: PageItem[]): Set<string> {
  const s = new Set<string>();
  for (const page of pages) {
    if (page.kind === 'asset') continue;
    if (page.kind === 'folder') s.add(page.docName.toLowerCase());
    const segments = page.docName.split('/');
    segments.pop();
    let folderPath = '';
    for (const segment of segments) {
      folderPath = folderPath ? `${folderPath}/${segment}` : segment;
      s.add(folderPath.toLowerCase());
    }
  }
  return s;
}

export function buildSourceWikiLinkLookup(pages: PageItem[]): WikiLinkLookupIndex {
  const docNames = new Set<string>();
  const assetPaths = new Set<string>();
  for (const page of pages) {
    if (page.kind === 'asset') assetPaths.add(page.docName.replace(/^\//, ''));
    else if (page.kind !== 'folder') docNames.add(page.docName);
  }
  return {
    pages: docNames,
    assetPaths,
    assetTargetKeys: buildWikiLinkAssetTargetKeys(assetPaths),
    pagesBySlug: buildPagesBySlugIndex(docNames, toWikiLinkSlug),
    pagesByBasename: buildPagesByBasenameIndex(docNames, toWikiLinkSlug),
  };
}

export type SourceWikiLinkDestination =
  | { kind: 'external'; url: string }
  | { kind: 'hash'; href: string };

export function resolveSourceWikiLinkDestination(
  target: string,
  anchor: string | null,
  lookup: WikiLinkLookupIndex,
): SourceWikiLinkDestination | null {
  const classified = resolveWikiLinkTarget(target, anchor, lookup);
  if (!classified) return null;
  if (classified.kind === 'external') return { kind: 'external', url: classified.url };
  if (classified.kind === 'asset') {
    const assetPath =
      resolveWikiLinkAssetTarget(classified.url, lookup.assetPaths ?? new Set<string>()) ??
      classified.url.replace(/^\//, '');
    return { kind: 'hash', href: hashFromAssetPath(assetPath) };
  }
  const docName = resolveWikiLinkTargetDocName(classified.docName, lookup) ?? classified.docName;
  return { kind: 'hash', href: hashFromDocName(docName, classified.anchor) };
}

export function wikiLinkSourceClass(
  inner: string,
  lookup: WikiLinkLookupIndex | null,
  knownTargets?: ReadonlySet<string> | null,
): string {
  if (lookup === null) return 'cm-wiki-link';
  const target = inner.split(/[#|]/)[0].trim();
  let resolved = resolvedSourceTargets.get(lookup);
  if (!resolved) {
    resolved = new Map();
    resolvedSourceTargets.set(lookup, resolved);
  }
  let targetResolved = resolved.get(target);
  if (target && targetResolved === undefined) {
    targetResolved = isResolvedWikiLinkTarget(target, lookup);
    resolved.set(target, targetResolved);
  }
  return target &&
    !targetResolved &&
    !knownTargets?.has(target.toLowerCase()) &&
    isLinkValidationVisible()
    ? 'cm-wiki-link cm-wiki-link-broken'
    : 'cm-wiki-link';
}

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const scope = view.state.facet(sourceScope);

  for (const { from, to } of view.visibleRanges) {
    const text = view.state.doc.sliceString(from, to);
    WIKI_LINK_RE.lastIndex = 0;
    let m = WIKI_LINK_RE.exec(text);
    while (m !== null) {
      const className = wikiLinkSourceClass(m[0].slice(2, -2), scope?.lookup ?? null, scope?.knownTargets);
      const mark = className.includes('cm-wiki-link-broken') ? wikiLinkBrokenMark : wikiLinkMark;
      builder.add(from + m.index, from + m.index + m[0].length, mark);
      m = WIKI_LINK_RE.exec(text);
    }
  }
  return builder.finish();
}

const wikiLinkDecorations = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    private lookupAtBuild: WikiLinkLookupIndex | null;
    private validationVisibleAtBuild: boolean;
    private readonly unsubscribePolicy: () => void;

    constructor(view: EditorView) {
      const scope = view.state.facet(sourceScope);
      this.lookupAtBuild = scope?.lookup ?? null;
      this.validationVisibleAtBuild = isLinkValidationVisible();
      this.decorations = buildDecorations(view);
      this.unsubscribePolicy = subscribeToLinkValidationPolicy(() => {
        try {
          view.dispatch({});
        } catch {}
      });
      if (scope && !this.lookupAtBuild && this.decorations.size) this.warmCache(view, scope);
    }

    update(update: ViewUpdate) {
      const scope = update.state.facet(sourceScope);
      const lookup = scope?.lookup ?? null;
      const scopeChanged = scope !== update.startState.facet(sourceScope);
      const hadLinks = this.decorations.size > 0;
      const validationVisible = isLinkValidationVisible();
      if (
        update.docChanged ||
        update.viewportChanged ||
        this.lookupAtBuild !== lookup ||
        this.validationVisibleAtBuild !== validationVisible
      ) {
        this.lookupAtBuild = lookup;
        this.validationVisibleAtBuild = validationVisible;
        this.decorations = buildDecorations(update.view);
      }
      if (scope && !lookup && this.decorations.size && (scopeChanged || !hadLinks)) {
        this.warmCache(update.view, scope);
      }
    }

    private warmCache(view: EditorView, scope: SourceScope) {
      getPages(scope)
        .then(() => {
          if (scope.controller.signal.aborted) return;
          try {
            view.dispatch({});
          } catch {}
        })
        .catch((err) => {
          if (!scope.controller.signal.aborted) console.warn('[wiki-link-source] warmCache fetch failed:', err);
        });
    }

    destroy() {
      this.unsubscribePolicy();
    }
  },
  { decorations: (v) => v.decorations },
);

const WIKI_LINK_FULL_RE = /\[\[([^[\]|#]+?)(?:#([^\]|]+?))?(?:\|([^\]]+?))?\]\]/g;

const wikiLinkClickHandler = EditorView.domEventHandlers({
  mousedown(event: MouseEvent, view: EditorView) {
    if (!event.ctrlKey && !event.metaKey) return false;
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (pos === null) return false;

    const line = view.state.doc.lineAt(pos);
    WIKI_LINK_FULL_RE.lastIndex = 0;
    let m = WIKI_LINK_FULL_RE.exec(line.text);
    while (m !== null) {
      const start = line.from + m.index;
      const end = start + m[0].length;
      if (pos >= start && pos <= end) {
        const target = m[1]?.trim();
        const anchor = m[2]?.trim() || null;
        if (target) {
          const destination = resolveSourceWikiLinkDestination(
            target,
            anchor,
            view.state.facet(sourceScope)?.lookup ?? EMPTY_WIKI_LINK_LOOKUP,
          );
          if (!destination) return false;
          event.preventDefault();
          if (destination.kind === 'external') {
            openExternalUrl(destination.url);
          } else if (shouldOpenInNewTab(event)) {
            openHashHrefInNewTab(destination.href);
          } else {
            window.location.hash = destination.href;
          }
        }
        return true;
      }
      m = WIKI_LINK_FULL_RE.exec(line.text);
    }
    return false;
  },
});

async function wikiLinkCompletionSource(
  context: CompletionContext,
  currentDocName: string | null,
): Promise<CompletionResult | null> {
  const textBefore = context.state.doc.sliceString(0, context.pos);

  const match = textBefore.match(/\[\[([^\]]*)$/);
  if (!match) return null;
  const scope = context.state.facet(sourceScope);
  if (!scope || scope.controller.signal.aborted) return null;

  const query = match[1];
  const triggerPos = context.pos - query.length;
  const hashIdx = query.indexOf('#');

  if (hashIdx > 0) {
    const pageTarget = query.slice(0, hashIdx);
    const anchorQuery = query.slice(hashIdx + 1);
    const anchorPos = triggerPos + hashIdx + 1;

    const [rank, headings] = await Promise.all([requestWikiLinkRank(anchorQuery), getHeadings(scope, pageTarget)]);
    if (context.aborted || scope.controller.signal.aborted || !headings.length || (rank && !rank.ok)) return null;

    const filtered = rank ? rank.ranker.filterHeadings(headings, anchorQuery) : defaultWikiLinkHeadings(headings);
    if (!filtered.length) return null;

    return {
      from: anchorPos,
      filter: false,
      options: filtered.map((h) => ({
        label: h.text,
        detail: `H${h.level}`,
        apply(view: EditorView, _c: unknown, from: number, to: number) {
          const suffix = view.state.doc.sliceString(to, to + 2) === ']]' ? '' : ']]';
          view.dispatch({
            changes: { from, to, insert: h.slug + suffix },
            selection: { anchor: from + h.slug.length + suffix.length },
          });
        },
      })),
    };
  }

  const [rank, pages, linkContext] = await Promise.all([
    requestWikiLinkRank(query),
    getPages(scope).catch((err) => {
      if (!scope.controller.signal.aborted) console.warn('[wiki-link-source] Failed to fetch pages:', err);
      return [] as PageItem[];
    }),
    getWikiLinkContext(scope, currentDocName),
  ]);
  if (context.aborted || scope.controller.signal.aborted || (rank && !rank.ok)) return null;
  const eligible = pages.filter((page) => page.kind !== 'folder');
  const filtered = rank ? rank.ranker.filterPages(eligible, query, linkContext) : defaultWikiLinkPages(eligible, linkContext);

  return {
    from: triggerPos,
    filter: false,
    options: filtered.map((p) => ({
      label: p.title,
      detail: p.title !== p.docName ? p.docName : undefined,
      apply(view: EditorView, _c: unknown, from: number, to: number) {
        const suffix = view.state.doc.sliceString(to, to + 2) === ']]' ? '' : ']]';
        const insert = p.kind === 'asset' ? `${p.docName}|${p.title}${suffix}` : p.docName + suffix;
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + insert.length },
        });
      },
    })),
  };
}

const wikiLinkTheme = EditorView.theme({
  '.cm-wiki-link': {
    color: 'var(--link-color)',
    fontWeight: '500',
  },
  '.cm-wiki-link:hover': {
    textDecoration: 'underline',
    cursor: 'pointer',
  },
});

export function createWikiLinkSourceExtension(currentDocName: string | null = null): Extension {
  return [
    wikiLinkDecorations,
    wikiLinkClickHandler,
    wikiLinkTheme,
    // CodeMirror deduplicates running queries by source identity even after closeCompletion.
    // Give each host binding a fresh source without resetting the selection or editor.
    markdownLanguage.data.compute([sourceScope], () => ({
      autocomplete: (context: CompletionContext) =>
        wikiLinkCompletionSource(context, currentDocName),
    })),
  ];
}

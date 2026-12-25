import {
  BacklinksSuccessSchema,
  ForwardLinksSuccessSchema,
  PageHeadingsSuccessSchema,
  PagesSuccessSchema,
  ProblemDetailsSchema,
} from '@inkeep/open-knowledge-core/schemas/api';
import { isHiddenDocName } from '@inkeep/open-knowledge-core/util/doc-name';
import type { HeadingEntry } from '@inkeep/open-knowledge-core/utils/slug';
import { fetchDocumentListShared } from '@/lib/documents-fetch';
import { okFetch } from '@/lib/ok-fetch';
import { HttpResponseParseError } from '../http-client';
import { EMPTY_WIKI_LINK_CONTEXT, type PageItem, type WikiLinkContext } from './wiki-link-defaults';

export interface FetchPagesOptions {
  includeFolders?: boolean;
}

export async function fetchPages(
  options: FetchPagesOptions = {},
  request = okFetch,
): Promise<PageItem[]> {
  const r = await request('/api/pages');
  let body: unknown;
  try {
    body = await r.json();
  } catch (cause) {
    throw new HttpResponseParseError('Pages response was not JSON', {
      cause,
      status: r.status,
    });
  }
  if (!r.ok) {
    const problem = ProblemDetailsSchema.safeParse(body);
    throw new Error(problem.success ? problem.data.title : `/api/pages responded with ${r.status}`);
  }
  const success = PagesSuccessSchema.safeParse(body);
  if (!success.success) {
    console.warn('[wiki-link-suggestion] /api/pages response schema drift:', success.error);
    return [];
  }
  const pages: PageItem[] = success.data.pages.map((page) => ({
    kind: 'page',
    docName: page.docName,
    title: page.title,
  }));

  let docData: { documents?: Array<{ kind?: string; path?: string }> };
  try {
    const { ok, status, body } = await fetchDocumentListShared(request);
    if (!ok) {
      console.warn('[wiki-link-suggestion] /api/documents responded with', status);
      return pages;
    }
    docData = (body ?? {}) as { documents?: Array<{ kind?: string; path?: string }> };
    if (!Array.isArray(docData.documents)) return pages;
  } catch (err) {
    console.warn('[wiki-link-suggestion] Failed to fetch referenced assets:', err);
    return pages;
  }

  const assets = docData.documents
    .filter((entry): entry is { kind: 'asset'; path: string } => {
      return entry.kind === 'asset' && typeof entry.path === 'string' && entry.path.length > 0;
    })
    .map((asset): PageItem => {
      const title = asset.path.split('/').pop() ?? asset.path;
      return { kind: 'asset', docName: `/${asset.path}`, title };
    });

  const files = docData.documents
    .filter((entry): entry is { kind: 'file'; path: string } => {
      return (
        entry.kind === 'file' &&
        typeof entry.path === 'string' &&
        entry.path.length > 0 &&
        !isHiddenDocName(entry.path)
      );
    })
    .map((file): PageItem => {
      const title = file.path.split('/').pop() ?? file.path;
      return { kind: 'asset', docName: `/${file.path}`, title };
    });

  if (!options.includeFolders) return [...pages, ...assets, ...files];

  const folders = docData.documents
    .filter((entry): entry is { kind: 'folder'; path: string } => {
      return entry.kind === 'folder' && typeof entry.path === 'string' && entry.path.length > 0;
    })
    .map((folder): PageItem => {
      const title = folder.path.split('/').pop() ?? folder.path;
      return { kind: 'folder', docName: folder.path, title };
    });

  return [...pages, ...assets, ...files, ...folders];
}

export async function fetchHeadings(docName: string, request = okFetch): Promise<HeadingEntry[]> {
  const r = await request(`/api/page-headings?docName=${encodeURIComponent(docName)}`);
  let body: unknown;
  try {
    body = await r.json();
  } catch (cause) {
    throw new HttpResponseParseError('Page headings response was not JSON', {
      cause,
      status: r.status,
    });
  }
  if (!r.ok) {
    const problem = ProblemDetailsSchema.safeParse(body);
    throw new Error(
      problem.success ? problem.data.title : `/api/page-headings responded with ${r.status}`,
    );
  }
  const success = PageHeadingsSuccessSchema.safeParse(body);
  if (!success.success) {
    console.warn('[wiki-link-suggestion] /api/page-headings response schema drift:', success.error);
    return [];
  }
  return success.data.headings ?? [];
}

async function fetchForwardLinkTargets(docName: string, request: typeof fetch): Promise<string[]> {
  try {
    const r = await request(`/api/forward-links?docName=${encodeURIComponent(docName)}`);
    if (!r.ok) {
      console.warn('[wiki-link-suggestion] /api/forward-links responded', r.status, docName);
      return [];
    }
    const success = ForwardLinksSuccessSchema.safeParse(await r.json());
    if (!success.success) return [];
    return success.data.forwardLinks.flatMap((link) => (link.kind === 'doc' ? [link.docName] : []));
  } catch (err) {
    console.warn('[wiki-link-suggestion] Failed to fetch forward links:', err);
    return [];
  }
}

async function fetchBacklinkSources(docName: string, request: typeof fetch): Promise<string[]> {
  try {
    const r = await request(`/api/backlinks?docName=${encodeURIComponent(docName)}`);
    if (!r.ok) {
      console.warn('[wiki-link-suggestion] /api/backlinks responded', r.status, docName);
      return [];
    }
    const success = BacklinksSuccessSchema.safeParse(await r.json());
    if (!success.success) return [];
    return success.data.backlinks.map((link) => link.source);
  } catch (err) {
    console.warn('[wiki-link-suggestion] Failed to fetch backlinks:', err);
    return [];
  }
}

export async function loadWikiLinkContext(
  currentDocName: string | null,
  request = okFetch,
): Promise<WikiLinkContext> {
  if (!currentDocName) return EMPTY_WIKI_LINK_CONTEXT;
  const [outgoing, incoming] = await Promise.all([
    fetchForwardLinkTargets(currentDocName, request),
    fetchBacklinkSources(currentDocName, request),
  ]);
  const connectedDocNames = new Set<string>([...outgoing, ...incoming]);
  connectedDocNames.delete(currentDocName);
  return { currentDocName, connectedDocNames };
}

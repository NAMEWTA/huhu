import { okFetch } from '@/lib/ok-fetch';
import {
  stripFrontmatter,
  unwrapFrontmatterFences,
} from '@inkeep/open-knowledge-core/extensions/frontmatter';
import {
  BacklinkCountsSuccessSchema,
  DocumentReadSuccessSchema,
} from '@inkeep/open-knowledge-core/schemas/api';
import { extractDocExcerpt } from './doc-excerpt.ts';

export interface InternalDocPreview {
  docName: string;
  title: string;
  folderPath: string | null;
  lastEditedAt: string | null;
  tags?: string[];
  backlinkCount?: number;
  excerpt?: string;
}

export interface InternalDocContentFields {
  tags: string[];
  excerpt: string;
}

export function deriveFolderPath(docName: string): string | null {
  const slashIndex = docName.lastIndexOf('/');
  return slashIndex > 0 ? docName.slice(0, slashIndex) : null;
}

export async function extractDocTags(content: string): Promise<string[]> {
  const { frontmatter } = stripFrontmatter(content);
  if (!frontmatter) return [];
  const { extractFrontmatterTags } = await import('@inkeep/open-knowledge-core/frontmatter/tags');
  return extractFrontmatterTags(unwrapFrontmatterFences(frontmatter));
}

export async function deriveContentFields(
  content: string,
  anchor: string | null,
): Promise<InternalDocContentFields | null> {
  const currentScopes = scopes;
  // Keep the excerpt usable after a failed chunk request. A new hover can retry the tags.
  const tags = await extractDocTags(content).catch(() => []);
  if (currentScopes !== scopes) return null;
  return { tags, excerpt: extractDocExcerpt(content, { anchor }) };
}

export const CONTENT_CACHE_MAX_ENTRIES = 128;

function newCache() {
  return {
    contentCache: new Map<string, string>(),
    backlinkCountCache: new Map<string, number>(),
    inflightContent: new Map<string, Promise<string | null>>(),
    inflightBacklink: new Map<string, Promise<number | null>>(),
  };
}
let scopes = new WeakMap<typeof okFetch, ReturnType<typeof newCache>>();

function cacheFor(request: typeof fetch) {
  let scope = scopes.get(request);
  if (!scope) {
    scope = newCache();
    scopes.set(request, scope);
  }
  return scope;
}

export function resetInternalDocPreviewCache(): void {
  scopes = new WeakMap();
}

async function fetchDocContent(docName: string, request: typeof fetch): Promise<string> {
  const res = await request(`/api/document?docName=${encodeURIComponent(docName)}`);
  if (!res.ok) throw new Error(`document read failed: ${res.status}`);
  return DocumentReadSuccessSchema.parse(await res.json()).content;
}

async function fetchBacklinkCount(docName: string, request: typeof fetch): Promise<number> {
  const res = await request(`/api/backlink-counts?docNames=${encodeURIComponent(docName)}`);
  if (!res.ok) throw new Error(`backlink-counts failed: ${res.status}`);
  const { counts } = BacklinkCountsSuccessSchema.parse(await res.json());
  return counts[docName] ?? 0;
}

export function loadDocContent(docName: string, request = okFetch): Promise<string | null> {
  const { contentCache, inflightContent } = cacheFor(request);
  const cached = contentCache.get(docName);
  if (cached !== undefined) {
    contentCache.delete(docName);
    contentCache.set(docName, cached);
    return Promise.resolve(cached);
  }
  const existing = inflightContent.get(docName);
  if (existing) return existing;
  const currentScopes = scopes;
  const promise = (async () => {
    try {
      const content = await fetchDocContent(docName, request);
      if (currentScopes !== scopes) return null;
      contentCache.set(docName, content);
      while (contentCache.size > CONTENT_CACHE_MAX_ENTRIES) {
        const oldest = contentCache.keys().next().value;
        if (oldest === undefined) break;
        contentCache.delete(oldest);
      }
      return content;
    } catch (err) {
      if (!(err instanceof Error) || err.name !== 'AbortError') {
        console.warn(
          '[link-preview] internal doc read failed:',
          err instanceof Error ? err.message : String(err),
        );
      }
      return null;
    } finally {
      inflightContent.delete(docName);
    }
  })();
  inflightContent.set(docName, promise);
  return promise;
}

export function loadBacklinkCount(docName: string, request = okFetch): Promise<number | null> {
  const { backlinkCountCache, inflightBacklink } = cacheFor(request);
  const cached = backlinkCountCache.get(docName);
  if (cached !== undefined) {
    backlinkCountCache.delete(docName);
    backlinkCountCache.set(docName, cached);
    return Promise.resolve(cached);
  }
  const existing = inflightBacklink.get(docName);
  if (existing) return existing;
  const currentScopes = scopes;
  const promise = (async () => {
    try {
      const count = await fetchBacklinkCount(docName, request);
      if (currentScopes !== scopes) return null;
      backlinkCountCache.set(docName, count);
      while (backlinkCountCache.size > CONTENT_CACHE_MAX_ENTRIES) {
        const oldest = backlinkCountCache.keys().next().value;
        if (oldest === undefined) break;
        backlinkCountCache.delete(oldest);
      }
      return count;
    } catch (err) {
      if (!(err instanceof Error) || err.name !== 'AbortError') {
        console.warn(
          '[link-preview] backlink-count read failed:',
          err instanceof Error ? err.message : String(err),
        );
      }
      return null;
    } finally {
      inflightBacklink.delete(docName);
    }
  })();
  inflightBacklink.set(docName, promise);
  return promise;
}

import type { PageListCacheSnapshot } from '@/editor/page-list-cache';

// 宿主能力开关（Huhu 新增，非上游文件）：服务端 lint / audit 在 Huhu 里不可用（spec Q2）。
// 宿主（OkRoot）在挂载时调用 setHostLintAvailable(false)；vendor 的 lint / audit 客户端据此不再发请求，
// 而不是发出请求再吃一个 404（OkHost.features 的落点）。上游默认可用，保持其原有行为。
let lintAvailable = true;

export function setHostLintAvailable(available: boolean): void {
  lintAvailable = available;
}

export function isHostLintAvailable(): boolean {
  return lintAvailable;
}

// Huhu compact task reference owners use their current authorized projection;
// generic editor and other compact surfaces retain native behavior.
export type HostWikiReferenceResult =
  | { state: 'resolved' | 'folder' | 'asset'; path: string }
  | { state: 'ambiguous'; candidates: readonly string[] }
  | { state: 'loading' | 'unavailable' | 'unresolved' };
export interface HostWikiReferenceScope {
  resolve(target: string): HostWikiReferenceResult;
  open(target: string, path?: string): boolean;
  canOpen: boolean;
  labels: Record<HostWikiReferenceResult['state'], string>;
}
const referenceScopes = new WeakMap<object, HostWikiReferenceScope>();
const referenceListeners = new WeakMap<object, Set<() => void>>();
const referenceRevisions = new WeakMap<object, number>();
export const getHostWikiReferenceRevision = (editor: object) => referenceRevisions.get(editor) ?? 0;
export function refreshHostWikiReferenceScope(editor: object): void {
  referenceRevisions.set(editor, getHostWikiReferenceRevision(editor) + 1);
  referenceListeners.get(editor)?.forEach(listener => listener());
}
export function isHostWikiReferenceDoc(docName: string | null | undefined): boolean {
  return !!docName && /^(?:compact-reference-view|compact-reference-input)\//.test(docName);
}
export const getHostWikiReferenceScope = (editor: object) => referenceScopes.get(editor);
export function subscribeHostWikiReferenceScope(editor: object, listener: () => void): () => void {
  const listeners = referenceListeners.get(editor) ?? new Set();
  referenceListeners.set(editor, listeners);
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function setHostWikiReferenceScope(editor: object, scope: HostWikiReferenceScope): () => void {
  referenceScopes.set(editor, scope);
  refreshHostWikiReferenceScope(editor);
  return () => {
    if (referenceScopes.get(editor) !== scope) return;
    referenceScopes.delete(editor);
    refreshHostWikiReferenceScope(editor);
  };
}

export interface HostWikiPages {
  session?: object;
  snapshot: PageListCacheSnapshot | null;
  openDocument(docName: string): void;
  openAsset(path: string): void;
}
// Only standalone OK editors have no entry. A parked Huhu editor must never
// fall through to another root's page list or hash listener.
const wikiPages = new WeakMap<object, HostWikiPages | null>();
export const getHostWikiPages = (editor: object) => wikiPages.get(editor);
export function bindHostWikiPages(editor: object, pages: HostWikiPages | null): () => void {
  wikiPages.set(editor, pages);
  refreshHostWikiReferenceScope(editor);
  return () => {
    if (wikiPages.get(editor) !== pages) return;
    wikiPages.set(editor, null);
    refreshHostWikiReferenceScope(editor);
  };
}

import { draftStorageErrors, type RecordDraft } from "./browser-drafts.js";
/** 退出前需要落盘的东西（编辑器里防抖中的内容等）：模块注册，Main 请求时统一执行。 */
type Flusher = () => Promise<"file" | "draft" | void>;
type Scope = string | undefined;
// Even an unbound scope has its own identity: a bind/release round cannot revive a prior permit.
let activeScope: { key: Scope } = { key: undefined };
const flushers = new Map<Flusher, Scope>();

/** A renderer can retain disconnected document sessions for a Vault that was switched away. */
export function bindVaultExitScope(key: string): () => void {
  const scope = { key };
  activeScope = scope;
  return () => {
    if (activeScope === scope) activeScope = { key: undefined };
  };
}

/** Pure check of the precise renderer exit scope, including a rebind with the same key. */
export function currentVaultExitScope(): () => boolean {
  const scope = activeScope;
  return () => activeScope === scope;
}

function activeEntries<T>(registrations: ReadonlyMap<T, Scope>): T[] {
  const key = activeScope.key;
  return [...registrations].filter(([, owner]) => owner === key).map(([entry]) => entry);
}

export function registerFlusher(fn: Flusher): () => void {
  flushers.set(fn, activeScope.key);
  return () => flushers.delete(fn);
}

export async function runFlushers(): Promise<{ files: number; drafts: number; failed?: true }> {
  const results = await Promise.allSettled(activeEntries(flushers).map(async (flush) => flush()));
  const failures = results.flatMap((result) => (result.status === "rejected" ? [result.reason as unknown] : []));
  if (failures.length) console.error(new AggregateError(failures, "退出前保存失败"));
  return {
    files: results.filter((result) => result.status === "fulfilled" && result.value === "file").length,
    drafts: results.filter((result) => result.status === "fulfilled" && result.value === "draft").length,
    ...(failures.length > 0 && { failed: true as const }),
  };
}

/** 有未保存修改的文档（切换 / 关闭 Vault 前列给用户选择：保存，或保留为草稿）。 */
export interface SavePermit {
  readonly revision: number;
  current(): boolean;
}
export interface DirtyDoc {
  revision(): number;
  saveRevision(permit: SavePermit): Promise<boolean | "draft">;
  holdAutosave?(): () => void;
  label: string;
  drain(): Promise<void>;
  isDirty(): boolean;
  /** 写入文件；返回是否成功。 */
  save(): Promise<boolean>;
  /** 只保留为草稿，不改文件。 */
  keepDraft(): Promise<void>;
  /** Browser-only local checkpoint, performed while the current page is still alive. */
  checkpoint?(record?: RecordDraft): void | boolean;
  subscribe?(changed: () => void): () => void;
}
const dirtyDocs = new Map<DirtyDoc, Scope>();
const dirtyListeners = new Set<() => void>();

function notifyDirtyDocs(): void {
  for (const listener of dirtyListeners) listener();
}

export function registerDirtyDoc(doc: DirtyDoc): () => void {
  dirtyDocs.set(doc, activeScope.key);
  const off = doc.subscribe?.(notifyDirtyDocs);
  notifyDirtyDocs();
  return () => {
    off?.();
    dirtyDocs.delete(doc);
    notifyDirtyDocs();
  };
}

/** Take the in-memory editor snapshot synchronously, before a session unmounts. */
export function checkpointBrowserDrafts(record?: RecordDraft): boolean {
  const errors = draftStorageErrors();
  let ok = true;
  for (const item of activeEntries(dirtyDocs)) {
    try {
      if (item.checkpoint?.(record) === false) ok = false;
    } catch {
      ok = false;
    }
  }
  return ok && errors === draftStorageErrors();
}

export function installBrowserDraftGuard(win: Window = window, doc: Document = document): () => void {
  const currentDocs = () => activeEntries(dirtyDocs).filter((item) => item.checkpoint);
  const checkpoint = () => checkpointBrowserDrafts();
  const unload = (event: BeforeUnloadEvent) => {
    checkpoint();
    if (currentDocs().some((item) => item.isDirty())) {
      event.preventDefault();
      event.returnValue = "有未保存内容";
    }
  };
  let listening = false;
  const watch = (needed: boolean) => {
    if (needed === listening) return;
    listening = needed;
    if (needed) win.addEventListener("beforeunload", unload);
    else win.removeEventListener("beforeunload", unload);
  };
  const sync = () => watch(currentDocs().some((item) => item.isDirty()));
  // A rich editor can still be holding input in its source bridge.
  const onInput = (event: Event) => {
    if ((event.target as Element | null)?.closest?.("[contenteditable]") && currentDocs().length) watch(true);
  };
  const hidden = () => {
    if (doc.visibilityState === "hidden") checkpoint();
  };
  dirtyListeners.add(sync);
  doc.addEventListener("input", onInput, true);
  doc.addEventListener("visibilitychange", hidden);
  win.addEventListener("pagehide", checkpoint);
  sync();
  return () => {
    dirtyListeners.delete(sync);
    doc.removeEventListener("input", onInput, true);
    doc.removeEventListener("visibilitychange", hidden);
    win.removeEventListener("pagehide", checkpoint);
    watch(false);
  };
}

export async function collectDirtyDocs(): Promise<DirtyDoc[]> {
  const scope = activeScope;
  const docs = activeEntries(dirtyDocs);
  await Promise.all(docs.map((doc) => doc.drain()));
  if (activeScope !== scope) throw new DOMException("资料库已切换", "AbortError");
  return activeEntries(dirtyDocs).filter((doc) => doc.isDirty());
}

export function isRegistered(doc: DirtyDoc) {
  return dirtyDocs.has(doc) && dirtyDocs.get(doc) === activeScope.key;
}
export function currentDirtyDocs() {
  return activeEntries(dirtyDocs).filter((doc) => doc.isDirty());
}
// Sample the revision in the same turn that finishes draining the editor bridges.
export async function settlementDocs() {
  const scope = activeScope;
  const registered = activeEntries(dirtyDocs);
  await Promise.all(registered.map((doc) => doc.drain()));
  if (activeScope !== scope || activeEntries(dirtyDocs).some((doc) => !registered.includes(doc)))
    throw new DOMException("编辑器已切换，请重试", "AbortError");
  return currentDirtyDocs().map((doc) => ({ doc, revision: doc.revision() }));
}

/** 按用户选择处理全部未保存文档；保存失败的改存草稿。返回仍然没能保住内容的文档名（保存与草稿都失败）。 */
export async function settleDirtyDocs(mode: "save" | "draft"): Promise<string[]> {
  const lost: string[] = [];
  await Promise.all(
    (await collectDirtyDocs()).map(async (d) => {
      if (mode === "save" && (await d.save().catch(() => false))) return;
      await d.keepDraft().catch(() => lost.push(d.label));
    }),
  );
  return lost;
}

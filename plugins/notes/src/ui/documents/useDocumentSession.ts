import {
  browserSessionLifetime,
  type RecordDraft,
  type VaultMetadata,
  queryKey,
  registerDirtyDoc,
  registerFlusher,
  useCapability,
  useDiscoveredCapabilities,
  useEngine,
  useQueryClient,
} from "@huhu/workbench";
import { releaseDocumentProviders } from "@huhu/editor/document-provider-lifetime";
import { isKnowledgeWikiPath, KNOWLEDGE_ROOTS } from "@huhu/contracts";
import type { RichEditorPort } from "@huhu/editor/rich";
import { browserNoteDraft } from "./browser-note-draft.js";
import { agentsSessionEngine } from "./agents-session-engine.js";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { archiveNoteRoute } from "../archives/route.js";
import { DocumentSession, type SessionConnection, type SessionSnapshot } from "./DocumentSession.js";
import { DocumentSessionRegistry, type SessionLease } from "./DocumentSessionRegistry.js";

/** 进程内唯一的会话登记表：会话生命周期长于组件（同一文件的多个标签 / park 的编辑器共用）。 */
export const documentSessions = new DocumentSessionRegistry();
const agentSessions = new WeakSet<DocumentSession>();
type Source = "note" | "agents";

const metadata = { view: "metadata" } as const;
type Grants = readonly { name: string }[];
type Read<T> = { status: "pending" | "success" | "error"; data: T | undefined } | undefined;
type Client = ReturnType<typeof useEngine>;
type Queries = ReturnType<typeof useQueryClient>;

// Wiki 编译器允许编辑集合首页和分类页。规范、使用说明、受管记忆和普通同名目录不参与交接。
export function desktopWikiPage(engine: Client, path: string): boolean {
  if (!isKnowledgeWikiPath(path) || engine.endpoint.host.kind !== "desktop") return false;
  const relative = path.slice(KNOWLEDGE_ROOTS.wiki.length + 1);
  const [collection, category, name, ...rest] = relative.split("/");
  if (!collection || !/^wiki-[a-f0-9]{24}$/.test(collection) || rest.length) return false;
  if (!category || (name && !["entities", "topics", "relations", "metrics", "open_questions"].includes(category)))
    return false;
  const filename = name ?? category;
  return /\.md$/i.test(filename) && !/^(?:mem-|(?:MEMORY|USAGE|_schema)\.md$)/i.test(filename);
}

export function hasDesktopWikiDraft(engine: Client, path: string): boolean {
  if (!desktopWikiPage(engine, path) || !documentSessions.isBound(engine.vaultId, engine.connectionGeneration))
    return false;
  const session = documentSessions.get(engine.vaultId, path);
  const snap = session?.getSnapshot();
  if (!session || !snap?.loaded || !snap.hasUnsaved) return false;
  const relative = path.slice(KNOWLEDGE_ROOTS.wiki.length + 1);
  // A home page can move within its collection. Use the confirmed file, never the edited buffer.
  return (
    relative.split("/").length === 3 ||
    relative.endsWith("/_index.md") ||
    !!session.wiki?.isHome(session.getPersistedText())
  );
}

type WikiRead = { version: string; text: string };

function canSaveWikiDraft(engine: Client, qc: Queries, path: string) {
  const session = documentSessions.get(engine.vaultId, path);
  const result = qc.getQueryState<WikiRead>(queryKey(engine.vaultId, "notes.read", { path }));
  if (!session || session.checkingWikiChange || result?.status !== "success" || !result.data) return false;
  return session.wiki?.samePage(session.getPersistedText(), result.data.text) !== false;
}

/** Authorization belongs to the current engine. The parked session only establishes draft identity. */
export function useWikiPageAccess(path: string, session: DocumentSession | null) {
  const wiki = desktopWikiPage(useEngine(), path);
  const currentPage = useCapability<WikiRead>("notes.read", { path }, { enabled: wiki });
  const baseline = wiki ? session?.getPersistedText() : null;
  const replaced = useMemo(
    () => !!baseline && !!currentPage.data && session?.wiki?.samePage(baseline, currentPage.data.text) === false,
    [session, baseline, currentPage.data],
  );
  const hidden = wiki && (!currentPage.isSuccess || replaced);
  useLayoutEffect(() => {
    if (!wiki || !session) return;
    if (hidden) return session.holdAutosave();
    const latest = session.getSnapshot();
    if (latest.hasUnsaved && latest.state !== "conflict" && currentPage.data?.version !== latest.baseVersion)
      session.notifyExternalChange("modified", undefined, currentPage.data?.version);
  }, [wiki, session, hidden, currentPage.data?.version]);
  return { wiki, currentPage, hidden, replaced };
}

const grantsKey = (engine: Client) =>
  queryKey(engine.vaultId, "capabilities.discovered", { connection: engine.connectionGeneration });

// 停用事件先于能力重列的回执。只记录本连接的失效边界，不缓存授权或另发请求。
function createWithdrawal() {
  const listeners = new Set<() => void>();
  let reason: "denied" | "pending" | undefined;
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => reason,
    set(next: typeof reason) {
      if (next === reason) return;
      reason = next;
      for (const listener of listeners) listener();
    },
  };
}
const withdrawals = new WeakMap<Client, ReturnType<typeof createWithdrawal>>();
function withdrawal(engine: Client) {
  const current = withdrawals.get(engine);
  if (current) return current;
  const created = createWithdrawal();
  withdrawals.set(engine, created);
  return created;
}

function observeNoteAccess(engine: Client, qc: Queries) {
  const boundary = withdrawal(engine);
  let cancel: (() => void) | undefined;
  const off = engine.onSessionObservation((event) => {
    if (!event || event.vaultId !== engine.vaultId) return;
    if (event.type === "plugin.stateChanged") {
      const payload = event.payload;
      if (!("id" in payload) || payload.id !== "notes" || !("state" in payload)) return;
      if (payload.state === "disabled" || payload.state === "failed") {
        cancel?.();
        boundary.set("denied");
        return;
      }
      if (payload.state !== "active" || !boundary.get()) return;
    } else if (event.type !== "knowledge.policyChanged") return;
    // Both filtered hosts publish a policy change on resync instead of the
    // underlying Notes event. Metadata can settle before discovery does.
    cancel?.();
    boundary.set("pending");
    const cache = qc.getQueryCache();
    const key = grantsKey(engine);
    const unsubscribe = cache.subscribe((change) => {
      if (change.type !== "updated" || change.action.type !== "success" || change.action.manual) return;
      const query = change.query;
      if (query.state !== qc.getQueryState(key)) return;
      // 首读可能被共享，工作台会在原 promise 结算后追加重读。
      void query.promise?.then(() => {
        const state = qc.getQueryState(key);
        if (cancel !== release || state !== query.state || state.isInvalidated || state.fetchStatus !== "idle") return;
        release();
        boundary.set(undefined);
      });
    });
    const release = () => {
      unsubscribe();
      cancel = undefined;
    };
    cancel = release;
  });
  return () => {
    off();
    cancel?.();
  };
}

function bodyAccess(vaultId: string, vault: Read<VaultMetadata>, grants: Read<Grants>) {
  if (vault?.status === "success" && vault.data?.id === vaultId && vault.data.readOnly) return "readonly";
  if (vault?.status === "error" || grants?.status === "error") return "failed";
  if (vault?.status !== "success" || grants?.status !== "success") return "pending";
  if (vault.data?.id !== vaultId || vault.data.readOnly !== false) return "failed";
  return grants.data?.some(({ name }) => name === "notes.save") ? "ready" : "denied";
}

// 富编辑器在 render 更换 onChange，随后才在 passive effect 更新端口。
// 只接收旧可写端口在本次同步结算中交付的原稿，异步回调仍按只读处理。
export function useNoteEditorPort(session: DocumentSession | null, encodingUnsupported: boolean) {
  const access = useNoteWriteAccess(session);
  const readOnly = !!access.notice || encodingUnsupported;
  const editor = useRef<RichEditorPort | null>(null);
  const draining = useRef(false);
  const writable = useRef<DocumentSession | null>(null);
  useLayoutEffect(() => {
    const previous = writable.current;
    writable.current = readOnly ? null : session;
    const port = editor.current;
    if (!readOnly || !session || previous !== session || !port || port.readOnly) return;
    draining.current = true;
    try {
      void port
        .flush()
        .catch((error: unknown) => session.setError(error instanceof Error ? error.message : String(error)));
    } finally {
      draining.current = false;
    }
  }, [readOnly, session]);
  return { ...access, editor, draining, readOnly };
}

export function useNoteWriteAccess(session: DocumentSession | null) {
  const engine = useEngine();
  const vault = useCapability<VaultMetadata>("vault.info", metadata);
  const grants = useDiscoveredCapabilities();
  const boundary = withdrawal(engine);
  const blocked = useSyncExternalStore(boundary.subscribe, boundary.get);
  const access = bodyAccess(engine.vaultId, vault, grants);
  const fileAccess = session?.getSnapshot().browserAccess;
  const state = access === "ready" ? (blocked ?? fileAccess ?? access) : access;
  const paused = state !== "ready";
  useLayoutEffect(() => {
    if (paused) return session?.holdAutosave();
  }, [paused, session]);
  const notice = {
    pending: "正在确认编辑权限，暂时只能阅读。",
    failed: "无法确认编辑权限，暂时只能阅读。",
    readonly: "此资料库以只读方式打开，不能编辑或保存文档。",
    denied: "当前没有保存笔记的权限。",
    ready: "",
  }[state];
  const retry = () => {
    if (fileAccess === "failed") session?.revalidateBrowserAccess();
    if (vault.isError || vault.data?.id !== engine.vaultId || vault.data.readOnly !== false) void vault.refetch();
    if (grants.isError) void grants.refetch();
  };
  return { notice, retry: state === "failed" ? retry : undefined };
}

function bindDocument(engine: Client, qc: Queries, path: string, source: Source = "note"): SessionConnection {
  const archive = archiveNoteRoute(path);
  const autosave = () =>
    qc.getQueryData<{ editor: { autosave: boolean } }>(queryKey(engine.vaultId, "settings.get"))?.editor.autosave;
  if (source === "agents") return { engine: agentsSessionEngine(engine), autosave };
  // The shell observes both queries across pages. Inspect their current
  // generation at submission, including queued saves after the editor parks.
  const canSaveBody = () =>
    !withdrawal(engine).get() &&
    (!desktopWikiPage(engine, path) || canSaveWikiDraft(engine, qc, path)) &&
    bodyAccess(
      engine.vaultId,
      qc.getQueryState<VaultMetadata>(queryKey(engine.vaultId, "vault.info", metadata)),
      qc.getQueryState<Grants>(grantsKey(engine)),
    ) === "ready";
  return {
    engine,
    autosave,
    canSaveBody,
    onSaved: () => {
      void qc.invalidateQueries({ queryKey: queryKey(engine.vaultId, "notes.backlinks", { path }) });
      if (archive?.kind === "archive")
        void qc.invalidateQueries({ queryKey: queryKey(engine.vaultId, "archives.read", { path: archive.path }) });
    },
  };
}

export function documentProviderScope(engine: ReturnType<typeof useEngine>): string {
  return `${engine.vaultId}:${engine.connectionGeneration}`;
}

/** Keeps document connections scoped to the active workbench, including while Notes is hidden. */
export function DocumentSessionConnection() {
  const engine = useEngine();
  const qc = useQueryClient();
  useLayoutEffect(() => {
    const { vaultId, connectionGeneration } = engine;
    const stopObserving = observeNoteAccess(engine, qc);
    const disconnect = documentSessions.bindVault(
      vaultId,
      connectionGeneration,
      (path, session) => bindDocument(engine, qc, path, agentSessions.has(session) ? "agents" : "note"),
      browserSessionLifetime(engine.endpoint)?.signal,
    );
    return () => {
      stopObserving();
      disconnect();
      // Preserve the deferred rebind check without importing an unmounted editor.
      queueMicrotask(() => {
        if (!documentSessions.isBound(vaultId, connectionGeneration))
          releaseDocumentProviders(documentProviderScope(engine));
      });
    };
  }, [engine, qc]);
  return null;
}

const EMPTY: SessionSnapshot = {
  loaded: false,
  text: "",
  state: "saved",
  baseVersion: "",
  dirtyRevision: 0,
  flushError: null,
  draft: null,
  format: { bom: false, eol: "none", finalNewline: false },
  hasUnsaved: false,
  writeUnconfirmed: false,
  preeditOnly: false,
};
const noopSubscribe = () => () => undefined;

/**
 * 取得 `path` 的会话引用（组件卸载 / path 变化时归还；最后一个引用归还时会话落盘或留草稿）。
 * 返回 `session`（未就绪时为 null）与其快照。
 */
export function useDocumentSession(
  path: string,
  autosave: boolean,
  source: Source = "note",
): { session: DocumentSession | null; snap: SessionSnapshot } {
  const engine = useEngine();
  const qc = useQueryClient();
  const [binding, setBinding] = useState<{ engine: typeof engine; session: DocumentSession } | null>(null);
  const session =
    binding?.engine === engine &&
    binding.session.id.path === path &&
    agentSessions.has(binding.session) === (source === "agents")
      ? binding.session
      : null;
  const autosaveRef = useRef(autosave);
  autosaveRef.current = autosave;

  useEffect(() => {
    const agents = path.startsWith(".agents/");
    if (agents !== (source === "agents") || (agents && engine.endpoint.host.kind !== "desktop")) return;
    const archive = archiveNoteRoute(path);
    const browserDraft = agents ? undefined : browserNoteDraft(engine.endpoint, path);
    const reportReleaseError = (err: unknown) => console.error(`释放文档会话失败：${path}`, err);
    let cancelled = false;
    let lease: SessionLease | null = null;
    void documentSessions
      .acquire(
        engine.vaultId,
        path,
        (id) => {
          const binding = bindDocument(engine, qc, path, source);
          const session = new DocumentSession({
            id,
            engine: binding.engine,
            wikiPage: desktopWikiPage(engine, path),
            ...(binding.canSaveBody && { canSaveBody: binding.canSaveBody }),
            ...(browserDraft && { browserDraft }),
            ...(binding.onSaved && { onSaved: binding.onSaved }),
            autosave: () => binding.autosave?.() ?? autosaveRef.current,
          });
          if (agents) agentSessions.add(session);
          return session;
        },
        (s) => {
          // 退出前落盘 / 切换 Vault 前的未保存文档：每个会话只注册一次，随会话销毁注销
          const offFlush = registerFlusher(() => s.flushForExit());
          const offDirty = registerDirtyDoc({
            label: path,
            drain: () => s.drainEditors(),
            isDirty: () => s.getSnapshot().hasUnsaved,
            save: () => s.flush({ untilClean: true }),
            revision: () => s.getSnapshot().dirtyRevision,
            holdAutosave: () => s.holdAutosave(),
            saveRevision: (permit) => s.saveRevision(permit),
            keepDraft: () => s.keepDraft(),
            ...(browserDraft && {
              checkpoint: (record?: RecordDraft) => s.checkpointForBrowser(record),
              subscribe: s.subscribe,
            }),
          });
          return () => (offFlush(), offDirty());
        },
      )
      .then((l) => {
        if (cancelled || agentSessions.has(l.session) !== agents) {
          void l.release().catch(reportReleaseError);
          return;
        }
        lease = l;
        setBinding({ engine, session: l.session });
        if (!l.session.getSnapshot().loaded)
          void l.session.load().catch((error: unknown) => {
            if (!cancelled) l.session.setError(error instanceof Error ? error.message : String(error));
          });
      });
    return () => {
      cancelled = true;
      // 策略刷新会重挂笔记模块。同一次提交内让原文件接手会话，避免抢先结算未保存的编辑。
      const handoff = archive?.kind === "archive" || hasDesktopWikiDraft(engine, path);
      void lease?.release({ handoff }).catch(reportReleaseError);
    };
  }, [engine, path, qc, source]);

  const snap = useSyncExternalStore(
    session ? session.subscribe : noopSubscribe,
    session ? session.getSnapshot : () => EMPTY,
  );
  return { session, snap };
}

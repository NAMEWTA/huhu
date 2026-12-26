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
import { extensionOf } from "@huhu/ui";
import { MARKDOWN_EXT } from "../../shared/text-encoding.js";
import { releaseDocumentProviders } from "@huhu/editor/document-provider-lifetime";
import type { RichEditorPort } from "@huhu/editor/rich";
import { browserNoteDraft } from "./browser-note-draft.js";
import { agentsSessionEngine } from "./agents-session-engine.js";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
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
  const state = bodyAccess(engine.vaultId, vault, grants);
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
    if (vault.isError || vault.data?.id !== engine.vaultId || vault.data.readOnly !== false) void vault.refetch();
    if (grants.isError) void grants.refetch();
  };
  return { notice, retry: state === "failed" ? retry : undefined };
}

function bindDocument(
  engine: ReturnType<typeof useEngine>,
  qc: ReturnType<typeof useQueryClient>,
  path: string,
  source: Source = "note",
): SessionConnection {
  const archive = archiveNoteRoute(path);
  const autosave = () =>
    qc.getQueryData<{ editor: { autosave: boolean } }>(queryKey(engine.vaultId, "settings.get"))?.editor.autosave;
  if (source === "agents") return { engine: agentsSessionEngine(engine), autosave };
  // The shell observes both queries across pages. Inspect their current
  // generation at submission, including queued saves after the editor parks.
  const canSaveBody = () =>
    bodyAccess(
      engine.vaultId,
      qc.getQueryState<VaultMetadata>(queryKey(engine.vaultId, "vault.info", metadata)),
      qc.getQueryState<Grants>(
        queryKey(engine.vaultId, "capabilities.discovered", { connection: engine.connectionGeneration }),
      ),
    ) === "ready";
  return {
    engine,
    autosave,
    ...(MARKDOWN_EXT.has(extensionOf(path)) && { canSaveBody }),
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
    const disconnect = documentSessions.bindVault(
      vaultId,
      connectionGeneration,
      (path, session) => bindDocument(engine, qc, path, agentSessions.has(session) ? "agents" : "note"),
      browserSessionLifetime(engine.endpoint)?.signal,
    );
    return () => {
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
      void lease?.release({ handoff: archive?.kind === "archive" }).catch(reportReleaseError);
    };
  }, [engine, path, qc, source]);

  const snap = useSyncExternalStore(
    session ? session.subscribe : noopSubscribe,
    session ? session.getSnapshot : () => EMPTY,
  );
  return { session, snap };
}

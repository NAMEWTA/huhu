import { Button, Dialog } from "@huhu/ui";
import type { NativeHistoryRow, NativeHistorySource, NativeHistoryWindow } from "@huhu/contracts";
import { host, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { Eye, History, Pin, Search } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "../i18n.js";

interface Entry {
  provider: "claude" | "codex" | "pi";
  historyId: string;
  revision: string;
  nativeSessionId: string;
  cwd: string;
  title: string;
  updatedAt: string;
  active: boolean;
  possiblyActive: boolean;
  pinned: boolean;
  canResume: boolean;
  canFork: boolean;
  resumeBlocked: string | null;
  forkBlocked: string | null;
}
type Browse = { entries: Entry[]; skipped: number; total: number; nextOffset: number | null; limitedProviders: Entry["provider"][] };
export type HistoryAction = "resume" | "fork";
export type HistorySelection = Pick<Entry, "provider" | "nativeSessionId" | "historyId"> & { allSpaces: boolean; historyRevision: string };
type LaunchPlan = { tab: () => Promise<void>; pane?: () => Promise<void>; paneLabel: string };
const PAGE_SIZE = 50;
const PROVIDERS = ["claude", "codex", "pi"] as const;
const reference = ({ provider, nativeSessionId, historyId, revision }: Entry) => ({ provider, nativeSessionId, historyId, historyRevision: revision });

interface Transcript {
  messages: { role: "user" | "assistant"; text: string; at: string | null }[];
  truncated: boolean;
}

type HistorySpace = { id: string; name?: string; root?: string; machineId?: string; revision?: number };

function TranscriptDialog({ space, allSpaces, entry, forkBlocked, onClose, actions }: { space: HistorySpace; allSpaces: boolean; entry: Entry; forkBlocked: string | null; onClose: () => void; actions: ReactNode }) {
  const nativeScope = host() && !allSpaces && space.machineId && space.revision ? { machineId: space.machineId, spaceId: space.id, spaceRevision: space.revision, provider: entry.provider } : undefined;
  const transcript = useCapability<Transcript>("homecli.history.local.read", { spaceId: space.id, allSpaces, ...reference(entry) }, { enabled: !nativeScope });
  const catalog = useCapability<{ entries: (NativeHistoryRow & { pinned: boolean })[] }>("homecli.history.list", nativeScope, { enabled: !!nativeScope });
  const [cursor, setCursor] = useState<string>();
  const sources = catalog.data?.entries.filter(({ nativeSessionId, sourceRevision, cwd }) => nativeSessionId === entry.nativeSessionId && sourceRevision === entry.revision && cwd === entry.cwd) ?? [];
  let source: NativeHistorySource | undefined;
  if (sources.length === 1) {
    const { title: _title, cwd: _cwd, updatedAt: _updatedAt, pinned: _pinned, ...selected } = sources[0]!;
    source = selected;
  }
  const native = useCapability<NativeHistoryWindow>("homecli.history.read", { source, ...(cursor && { cursor }) }, { enabled: !!source });
  const messages = nativeScope ? native.data?.fragments.map(({ role, quote, at }) => ({ role, text: quote, at })) : transcript.data?.messages;
  const failure = nativeScope ? (catalog.error ?? native.error) : transcript.error;
  return (
    <Dialog open title={entry.title} description="原生会话的只读记录。" testId="history-transcript" onClose={onClose} actions={actions}>
      {forkBlocked ? <p id={`history-fork-reason-${entry.historyId}`}>{forkBlocked}</p> : null}
      {failure ? (
        <p role="alert" className="hu-callout danger">
          {failure.message}
        </p>
      ) : null}
      {nativeScope && catalog.isSuccess && !source ? <p role="status">原生来源已变化或不在当前结果中，请重新查询。</p> : null}
      {native.data?.state === "missing" || native.data?.state === "changed" ? <p role="status">原生来源已变化，请重新查询。</p> : null}
      {native.data?.state === "partial" || transcript.data?.truncated ? <p role="status">超出上限或无法解读的记录已省略。</p> : null}
      {(nativeScope ? catalog.isFetching || native.isFetching : transcript.isFetching) ? <p role="status">正在读取原句…</p> : null}
      <div className="homecli-history-transcript">
        {messages?.map((message, index) => (
          <div key={native.data?.fragments[index]?.eventId ?? index} data-testid="transcript-message" data-role={message.role}>
            <strong>{message.role === "user" ? "你" : message.role === "tool" ? "工具回执" : "助手"}</strong>
            <div>{message.text}</div>
          </div>
        ))}
        {messages?.length === 0 ? <p>没有可显示的文字内容。</p> : null}
      </div>
      {native.data?.cursor ? (
        <Button onClick={() => setCursor(native.data!.cursor!)} disabled={native.isFetching}>
          下一页原句
        </Button>
      ) : null}
    </Dialog>
  );
}

export function HistoryPanel({
  space,
  writable,
  canLaunch,
  planLaunch,
  onLocate,
}: {
  space: HistorySpace;
  writable: boolean;
  canLaunch: boolean;
  planLaunch: (selection: HistorySelection, action: HistoryAction) => LaunchPlan | null;
  onLocate: (selection: HistorySelection) => Promise<void>;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [viewing, setViewing] = useState<Entry | null>(null);
  const [confirming, setConfirming] = useState<{ entry: Entry; action: HistoryAction; plan: LaunchPlan } | null>(null);
  const [destination, setDestination] = useState<"tab" | "pane">("tab");
  const [filter, setFilter] = useState<"all" | "active" | "resumable">("all");
  const [provider, setProvider] = useState<Entry["provider"] | "">("");
  const [allSpaces, setAllSpaces] = useState(false);
  const [offset, setOffset] = useState(0);
  const scope = { spaceId: space.id, allSpaces };
  const history = useCapability<Browse>("homecli.history.local.list", { ...scope, query, filter, provider: provider || undefined, offset, limit: PAGE_SIZE });
  const results = useRef<HTMLHeadingElement>(null);
  const focusPage = useRef(false);

  useEffect(() => {
    if (focusPage.current && !history.isFetching && history.data) {
      focusPage.current = false;
      results.current?.focus();
    }
  }, [history.data, history.isFetching]);

  function changePage(next: number) {
    focusPage.current = true;
    setOffset(next);
  }

  function resetPage() {
    focusPage.current = false;
    setOffset(0);
    setError(null);
  }

  function selectLaunch(e: Entry, action: HistoryAction) {
    const plan = planLaunch({ ...reference(e), allSpaces }, action);
    if (!plan) return;
    setViewing(null);
    setDestination("tab");
    setConfirming({ entry: e, action, plan });
  }

  async function locate(e: Entry) {
    setBusy(e.historyId);
    setError(null);
    try {
      await onLocate({ ...reference(e), allSpaces });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function togglePin(e: Entry) {
    setError(null);
    try {
      await engine.call("homecli.history.local.pin", { ...scope, ...reference(e), pinned: !e.pinned }, { write: true });
      if (offset > 0) changePage(0);
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "homecli.history.local.list" });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const entries = history.data?.entries ?? [];
  const viewingStatus = viewing && (entries.find((entry) => entry.historyId === viewing.historyId) ?? viewing);
  const skipped = history.data?.skipped ?? 0;
  const FILTERS: ["all" | "active" | "resumable", string][] = [
    ["all", t.history.filterAll],
    ["active", t.history.active],
    ["resumable", t.history.filterResumable],
  ];
  return (
    <section data-testid="homecli-history" aria-label={t.history.title} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
      <div className="homecli-sidebar-head">
        <span>
          <History size={15} aria-hidden />
          {t.history.title}
        </span>
        {history.data ? <span className="homecli-count">{history.data.total}</span> : null}
      </div>
      <div className="homecli-history-space">
        {space.name ?? ""}
        <small title={space.root}>{space.root}</small>
      </div>
      <div className="homecli-history-search">
        <Search size={14} aria-hidden />
        <input
          type="search"
          aria-label={t.history.search}
          placeholder={t.history.searchPlaceholder}
          maxLength={256}
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            resetPage();
          }}
        />
      </div>
      <div className="homecli-history-filters">
        <label>
          范围{" "}
          <select
            value={allSpaces ? "all" : "space"}
            onChange={(event) => {
              setAllSpaces(event.currentTarget.value === "all");
              resetPage();
            }}
          >
            <option value="space">当前 Space</option>
            <option value="all">所有本机 Space</option>
          </select>
        </label>
        <label>
          提供方{" "}
          <select
            value={provider}
            onChange={(event) => {
              setProvider(PROVIDERS.find((id) => id === event.currentTarget.value) ?? "");
              resetPage();
            }}
          >
            <option value="">全部</option>
            {PROVIDERS.map((id) => (
              <option key={id} value={id}>
                {t.history.provider[id]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="homecli-history-filters" role="group" aria-label={t.history.filters}>
        {FILTERS.map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-pressed={filter === id}
            onClick={() => {
              setFilter(id);
              resetPage();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="homecli-history-list" aria-busy={history.isFetching}>
        {history.data ? (
          <h3 ref={results} tabIndex={-1} className="homecli-small-empty">
            共 {history.data.total} 条记录{entries.length ? `，显示第 ${offset + 1}–${offset + entries.length} 条` : ""}
          </h3>
        ) : null}
        {history.isError ? (
          <div role="alert" className="hu-callout danger">
            <p>{history.error instanceof Error ? history.error.message : String(history.error)}</p>
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="hu-callout danger">
            <p>{error}</p>
          </div>
        ) : null}
        {skipped > 0 ? (
          <p className="homecli-small-empty" data-testid="history-skipped">
            {t.history.skipped(skipped)}
          </p>
        ) : null}
        {history.data?.limitedProviders.length ? <p className="homecli-small-empty">{history.data.limitedProviders.map((id) => t.history.provider[id]).join("、")} 有更多历史文件，当前仅搜索最近的记录。</p> : null}
        {!history.data && !history.isError ? <p className="homecli-small-empty">正在扫描会话历史…</p> : null}
        {history.data && entries.length === 0 ? <p className="homecli-small-empty">{query || provider || filter !== "all" ? t.history.noMatch : t.history.empty}</p> : null}
        {entries.map((e) => {
          const resumeReasonId = !e.active && e.resumeBlocked ? `history-resume-reason-${e.historyId}` : undefined;
          return (
            <div key={e.historyId} className="homecli-history-item" data-testid="history-item">
              <span className={`homecli-provider-mark provider-${e.provider}`}>{e.provider.slice(0, 1).toUpperCase()}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong data-testid="history-title">{e.title}</strong>
                <small>
                  {t.history.provider[e.provider]}
                  {e.active ? ` · ${t.history.active}` : ""}
                </small>
                <time>{new Date(e.updatedAt).toLocaleString("zh-CN", { hour12: false })}</time>
                {resumeReasonId ? <small id={resumeReasonId}>{e.resumeBlocked}</small> : null}
              </span>
              <button
                type="button"
                className={`homecli-pin${e.pinned ? " homecli-pinned" : ""}`}
                aria-pressed={e.pinned}
                aria-label={e.pinned ? t.history.unpin(e.title) : t.history.pin(e.title)}
                disabled={!writable}
                data-testid="history-pin"
                onClick={() => void togglePin(e)}
              >
                <Pin size={12} aria-hidden />
              </button>
              <button type="button" className="homecli-pin" aria-label={`查看记录 ${e.title}`} title="只读查看这次会话的对话记录" data-testid="history-view" onClick={() => setViewing(e)}>
                <Eye size={12} aria-hidden />
              </button>
              {e.active ? (
                <Button disabled={busy !== null} loading={busy === e.historyId} data-testid="history-locate" onClick={() => void locate(e)}>
                  前往会话
                </Button>
              ) : (
                <Button disabled={!e.canResume || !canLaunch} aria-describedby={resumeReasonId} data-testid="history-resume" onClick={() => selectLaunch(e, "resume")}>
                  {t.history.resume}
                </Button>
              )}
            </div>
          );
        })}
        {offset > 0 || history.data?.nextOffset != null ? (
          <div className="homecli-history-filters" role="group" aria-label="历史分页">
            <button type="button" disabled={offset === 0 || history.isFetching} onClick={() => changePage(Math.max(0, offset - PAGE_SIZE))}>
              上一页
            </button>
            <button type="button" disabled={history.data?.nextOffset == null || history.isFetching} onClick={() => changePage(history.data?.nextOffset ?? offset)}>
              下一页
            </button>
          </div>
        ) : null}
      </div>
      <div className="homecli-history-footnote">{t.history.note}</div>
      {viewing && viewingStatus ? (
        <TranscriptDialog
          space={space}
          allSpaces={allSpaces}
          entry={viewing}
          forkBlocked={viewingStatus.forkBlocked}
          onClose={() => setViewing(null)}
          actions={
            <Button
              disabled={!canLaunch || !viewingStatus.canFork}
              aria-describedby={viewingStatus.forkBlocked ? `history-fork-reason-${viewing.historyId}` : undefined}
              data-testid="history-fork"
              onClick={() => selectLaunch(viewing, "fork")}
            >
              创建分支
            </Button>
          }
        />
      ) : null}
      {confirming ? (
        <Dialog
          open
          title={confirming.action === "resume" ? "恢复原会话" : "创建会话分支"}
          description={confirming.entry.title}
          testId="history-launch"
          onClose={() => setConfirming(null)}
          actions={
            <Button
              onClick={() => {
                const open = confirming.plan[destination];
                setConfirming(null);
                void open?.();
              }}
            >
              {confirming.action === "resume" ? "恢复会话" : "创建分支"}
            </Button>
          }
        >
          <p>
            {space.name} · {confirming.action === "fork" && confirming.entry.provider === "pi" ? space.root : confirming.entry.cwd}
          </p>
          <label>
            打开位置{" "}
            <select value={destination} onChange={(event) => setDestination(event.currentTarget.value === "pane" ? "pane" : "tab")}>
              <option value="tab">打开新标签页</option>
              {confirming.plan.pane ? <option value="pane">{confirming.plan.paneLabel}</option> : null}
            </select>
          </label>
        </Dialog>
      ) : null}
    </section>
  );
}

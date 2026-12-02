import { useEffect, useRef, useState } from "react";
import { Badge, Button, IconButton } from "@huhu/ui";
import { createRequestId, useCapability, useEngine } from "@huhu/workbench";
import { Pin, PinOff } from "lucide-react";
import { agentIds, type AgentId } from "../shared/catalog.js";
import type { WorkbenchHistoryRow, WorkbenchHistoryWindow } from "../shared/native-history.js";
import type { WorkspaceView } from "../shared/workspace-layout.js";
import { AgentIcon } from "./AgentIcon.js";
import { HistoryFilters } from "./history/HistoryFilters.js";

type Row = WorkbenchHistoryRow & { pinned: boolean };
const sourceOf = ({ title: _title, cwd: _cwd, updatedAt: _at, pinned: _pinned, partial: _partial, ...source }: Row) => source;

export function TargetHistory({
  target,
  machine,
  view,
  connected,
  onTerminal,
}: {
  target: { machineId: string; spaceId: string; spaceRevision: number };
  machine: string;
  view?: WorkspaceView | undefined;
  connected: boolean;
  onTerminal(view: WorkspaceView, id: string): void;
}) {
  const engine = useEngine();
  const { machineId, spaceId, spaceRevision } = target;
  const [provider, setProvider] = useState<AgentId | "">("");
  const [query, setQuery] = useState("");
  const catalogScope = JSON.stringify([machineId, spaceId, spaceRevision, provider, connected]);
  const [catalog, setCatalog] = useState<{ scope: string; rows: Row[] }>();
  const rows = catalog?.scope === catalogScope ? catalog.rows : undefined;
  const [catalogError, setCatalogError] = useState<string>();
  const [reload, setReload] = useState(0);
  const [limited, setLimited] = useState(false);
  const [selected, setSelected] = useState<string>();
  const launchRequests = useRef(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const entry = rows?.find(({ sourceId }) => sourceId === selected);
  const preview = useCapability<WorkbenchHistoryWindow>("homecli.history.read", { source: entry && sourceOf(entry), tail: true }, { enabled: connected && !!entry });

  useEffect(() => {
    setCatalog(undefined);
    setCatalogError(undefined);
    setSelected(undefined);
    setLimited(false);
    if (!connected) return;
    const controller = new AbortController();
    void Promise.allSettled((provider ? [provider] : agentIds).map((id) => engine.call<{ entries: Row[]; limited: boolean }>("homecli.history.list", { machineId, spaceId, spaceRevision, provider: id }, { signal: controller.signal }))).then(
      (results) => {
        if (controller.signal.aborted) return;
        const values = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
        const failure = results.find((result) => result.status === "rejected");
        if (failure) setCatalogError(failure.reason instanceof Error ? failure.reason.message : String(failure.reason));
        setLimited(values.some((value) => value.limited));
        setCatalog({
          scope: catalogScope,
          rows: values.flatMap(({ entries }) => entries).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)),
        });
      },
    );
    return () => controller.abort();
  }, [engine, connected, machineId, spaceId, spaceRevision, provider, reload, catalogScope]);

  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }

  const needle = query.trim().toLocaleLowerCase();
  function renderPanel(category: AgentId | "") {
    const active = category === provider;
    // The all-provider response already contains the same provider reads. A swipe never starts more.
    const panelRows = active ? rows : !provider ? rows?.filter((row) => row.provider === category) : undefined;
    const visible = panelRows?.filter((row) => `${row.title} ${row.nativeSessionId} ${row.cwd}`.toLocaleLowerCase().includes(needle));
    return (
      <>
        {!connected ? <p role="status">{machine} 当前离线。</p> : null}
        {active && (error || catalogError) ? (
          <div role="alert">
            <p>{error ?? catalogError}</p>
            {catalogError && <Button onClick={() => setReload(reload + 1)}>重新查询</Button>}
          </div>
        ) : null}
        {active && rows && limited ? <p role="status">目标资料目录超过此次查询上限。</p> : null}
        {connected && !panelRows ? <p role="status">{active ? "正在扫描会话历史…" : "选择此分类后读取会话。"}</p> : null}
        {visible?.length === 0 ? <p role="status">当前 Space 没有匹配的会话。</p> : null}
        <ul className="homecli-history-rows" aria-busy={connected && !panelRows}>
          {visible?.map((row) => (
            <li key={row.sourceId} data-testid="history-item">
              <button type="button" className="homecli-history-entry" aria-expanded={selected === row.sourceId} onClick={() => setSelected(selected === row.sourceId ? undefined : row.sourceId)}>
                <AgentIcon id={row.provider} />
                <strong data-testid="history-title">
                  {row.pinned ? "已固定 · " : ""}
                  {row.title}
                </strong>
                <Badge tone={row.partial ? "warning" : "success"}>{row.partial ? "部分" : "完整"}</Badge>
                <small title={row.cwd}>
                  {machine} · {row.nativeSessionId} · <time dateTime={row.updatedAt}>{new Date(row.updatedAt).toLocaleString("zh-CN")}</time>
                </small>
              </button>
            </li>
          ))}
        </ul>
        {active && entry ? (
          <div className="homecli-history-preview" data-testid="history-transcript">
            <header className="homecli-tools-section-head">
              <strong>{entry.title}</strong>
              <IconButton
                icon={entry.pinned ? PinOff : Pin}
                label={entry.pinned ? "取消固定" : "固定会话"}
                disabled={!view?.writable || busy}
                onClick={() =>
                  void perform(async () => {
                    const pinned = !entry.pinned;
                    await engine.call("homecli.history.pin", { source: sourceOf(entry), pinned }, { write: true });
                    setCatalog((prior) => {
                      if (prior?.scope !== catalogScope) return prior;
                      return { ...prior, rows: prior.rows.map((row) => (row.sourceId === entry.sourceId ? { ...row, pinned } : row)) };
                    });
                  })
                }
              />
            </header>
            <small>{entry.cwd}</small>
            {preview.isFetching ? <p role="status">正在读取原句…</p> : null}
            {preview.error ? <p role="alert">{preview.error.message}</p> : null}
            {preview.data?.state === "changed" || preview.data?.state === "missing" ? <p role="status">来源已变化，请重新查询历史。</p> : null}
            {preview.data?.state === "partial" ? <p role="status">仅有部分记录可读。</p> : null}
            <div className="homecli-history-transcript">
              {preview.data?.fragments.map(({ eventId, quote, role }) => (
                <div key={eventId} data-testid="transcript-message">
                  <strong>{role === "user" ? "你" : role === "tool" ? "工具回执" : "助手"}</strong>
                  <div>{quote}</div>
                </div>
              ))}
            </div>
            <div className="homecli-history-actions">
              {(entry.provider === "agy" ? (["resume"] as const) : (["resume", "fork"] as const)).map((action) => (
                <Button
                  key={action}
                  variant={action === "resume" ? "primary" : "secondary"}
                  disabled={busy || !view?.writable || !(preview.data?.state === "exact" || preview.data?.state === "partial")}
                  onClick={() =>
                    void perform(async () => {
                      if (!view) return;
                      const key = `${entry.sourceId}:${action}`;
                      const id = launchRequests.current.get(key) ?? `hc-terminal-${createRequestId()}`;
                      launchRequests.current.set(key, id);
                      const result = await engine.call<{ terminal: { id: string }; workspace: WorkspaceView }>("homecli.history.launch", { source: sourceOf(entry), action, id, baseVersion: view.version }, { write: true });
                      launchRequests.current.delete(key);
                      onTerminal(result.workspace, result.terminal.id);
                    })
                  }
                >
                  {action === "resume" ? "在原目录恢复" : "分支为新会话"}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <section aria-label="目标机会话历史" data-testid="homecli-history" className="homecli-history-section">
      <HistoryFilters provider={provider} query={query} onProvider={setProvider} onQuery={setQuery} renderPanel={renderPanel} />
    </section>
  );
}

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
type Catalog = { rows: Row[]; limited: boolean; error?: string };
const sourceOf = ({ title: _title, cwd: _cwd, updatedAt: _at, pinned: _pinned, partial: _partial, ...source }: Row) => source;
const compareRows = (a: Row, b: Row) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt);

export function TargetHistory({
  target,
  machine,
  view,
  connected,
  onTerminal,
}: {
  target: { machineId: string; spaceId: string; spaceRevision: number; checkoutRoot?: string | undefined };
  machine: string;
  view?: WorkspaceView | undefined;
  connected: boolean;
  onTerminal(view: WorkspaceView, id: string): void;
}) {
  const engine = useEngine();
  const { machineId, spaceId, spaceRevision, checkoutRoot } = target;
  const [provider, setProvider] = useState<AgentId | "">("");
  const [query, setQuery] = useState("");
  const catalogScope = JSON.stringify([engine.vaultId, machineId, spaceId, spaceRevision, checkoutRoot]);
  const [catalog, setCatalog] = useState<{ scope: string; categories: Partial<Record<AgentId | "", Catalog>> }>();
  const categories = connected && catalog?.scope === catalogScope ? catalog.categories : undefined;
  const current = categories?.[provider];
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<string>();
  const launchRequests = useRef(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const entry = current?.rows.find(({ sourceId }) => sourceId === selected);
  const preview = useCapability<WorkbenchHistoryWindow>("homecli.history.read", { source: entry && sourceOf(entry), tail: true }, { enabled: connected && !!entry });

  useEffect(() => {
    setSelected(undefined);
    if (!connected) {
      setCatalog(undefined);
      return;
    }
    const controller = new AbortController();
    void Promise.allSettled(
      (provider ? [provider] : agentIds).map(async (id) => ({
        id,
        ...(await engine.call<{ entries: Row[]; limited: boolean }>("homecli.history.list", { machineId, spaceId, spaceRevision, checkoutRoot, provider: id }, { signal: controller.signal })),
      })),
    ).then((results) => {
      if (controller.signal.aborted) return;
      const values = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
      const failure = results.find((result) => result.status === "rejected");
      setCatalog((prior) => {
        const categories = prior?.scope === catalogScope ? { ...prior.categories } : {};
        // All providers are read individually, so successful replies can also preview their own category.
        if (!provider) for (const { id, entries, limited } of values) categories[id] = { rows: [...entries].sort(compareRows), limited };
        categories[provider] = {
          rows: values.flatMap(({ entries }) => entries).sort(compareRows),
          limited: values.some((value) => value.limited),
          ...(failure && { error: failure.reason instanceof Error ? failure.reason.message : String(failure.reason) }),
        };
        return { scope: catalogScope, categories };
      });
    });
    return () => controller.abort();
  }, [engine, connected, machineId, spaceId, spaceRevision, checkoutRoot, provider, reload, catalogScope]);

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
    const panel = categories?.[category];
    const panelRows = panel?.rows;
    const visible = panelRows?.filter((row) => `${row.title} ${row.nativeSessionId} ${row.cwd}`.toLocaleLowerCase().includes(needle));
    return (
      <>
        {!connected ? <p role="status">{machine} 当前离线。</p> : null}
        {active && (error || panel?.error) ? (
          <div role="alert">
            <p>{error ?? panel?.error}</p>
            {panel?.error && <Button onClick={() => setReload(reload + 1)}>重新查询</Button>}
          </div>
        ) : null}
        {panel?.limited ? <p role="status">目标资料目录超过此次查询上限。</p> : null}
        {connected && !panelRows ? <p role="status">{active ? "正在扫描会话历史…" : "选择此分类后读取会话。"}</p> : null}
        {visible?.length === 0 ? <p role="status">当前 Space 没有匹配的会话。</p> : null}
        <ul className="homecli-history-rows" aria-busy={connected && !panelRows}>
          {visible?.map((row) => (
            <li key={row.sourceId} className="homecli-history-list-row" data-row-actions="" data-testid="history-item">
              <Button variant="ghost" type="button" className="homecli-history-entry" aria-expanded={selected === row.sourceId} onClick={() => setSelected(selected === row.sourceId ? undefined : row.sourceId)}>
                <AgentIcon id={row.provider} />
                <strong data-testid="history-title">
                  {row.pinned ? "已固定 · " : ""}
                  {row.title}
                </strong>
                <Badge tone={row.partial ? "warning" : "success"}>{row.partial ? "部分" : "完整"}</Badge>
                <small title={row.cwd}>
                  {machine} · {row.nativeSessionId}
                </small>
              </Button>
              <span className="homecli-history-tail">
                <time dateTime={row.updatedAt} title={new Date(row.updatedAt).toLocaleString("zh-CN")}>
                  {new Date(row.updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
                </time>
                <IconButton
                  icon={row.pinned ? PinOff : Pin}
                  label={row.pinned ? `取消固定 ${row.title}` : `固定会话 ${row.title}`}
                  aria-pressed={row.pinned}
                  controlSize="compact"
                  rowAction="on-interaction"
                  disabled={!view?.writable || busy}
                  onClick={() =>
                    void perform(async () => {
                      const pinned = !row.pinned;
                      await engine.call("homecli.history.pin", { source: sourceOf(row), pinned }, { write: true });
                      setCatalog((prior) => {
                        if (prior?.scope !== catalogScope) return prior;
                        const categories = { ...prior.categories };
                        for (const category of ["", row.provider] as const) {
                          const panel = categories[category];
                          if (panel) categories[category] = { ...panel, rows: panel.rows.map((candidate) => (candidate.sourceId === row.sourceId ? { ...candidate, pinned } : candidate)) };
                        }
                        return { ...prior, categories };
                      });
                    })
                  }
                />
              </span>
            </li>
          ))}
        </ul>
        {active && entry ? (
          <div className="homecli-history-preview" data-testid="history-transcript">
            <header className="homecli-tools-section-head">
              <strong>{entry.title}</strong>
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

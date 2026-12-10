import { DialogPresence, Select, Badge, Button, Dialog, IconButton } from "@huhu/ui";
import { queryKey, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { Pin, PinOff } from "lucide-react";
import { useState } from "react";
import { agentById, type AgentId } from "../../shared/catalog.js";
import type { Space } from "../../shared/space.js";
import { AgentIcon } from "../AgentIcon.js";
import { HistoryFilters } from "./HistoryFilters.js";

interface Entry {
  provider: AgentId;
  historyId: string;
  revision: string;
  nativeSessionId: string;
  cwd: string;
  title: string;
  updatedAt: string;
  active: boolean;
  pinned: boolean;
  partial?: boolean;
  canResume: boolean;
  canFork: boolean;
  resumeBlocked: string | null;
  forkBlocked: string | null;
}
type Browse = { entries: Entry[]; nextOffset: number | null; total: number; skipped: number };
export type HistoryAction = "resume" | "fork";
export type HistorySelection = Pick<Entry, "provider" | "nativeSessionId" | "historyId"> & { allSpaces: boolean; historyRevision: string };
type LaunchPlan = { tab: () => Promise<void>; pane?: () => Promise<void>; paneLabel: string };
const pageSize = 50;
const reference = ({ provider, nativeSessionId, historyId, revision }: Entry): HistorySelection => ({ provider, nativeSessionId, historyId, historyRevision: revision, allSpaces: false });

type Transcript = { messages: { role: "user" | "assistant"; text: string; at: string | null }[]; truncated: boolean };

export function HistoryPanel({
  space,
  checkoutRoot,
  writable,
  canLaunch,
  planLaunch,
  onLocate,
}: {
  space: Space;
  checkoutRoot?: string | undefined;
  writable: boolean;
  canLaunch: boolean;
  planLaunch(selection: HistorySelection, action: HistoryAction): LaunchPlan | null;
  onLocate(selection: HistorySelection): Promise<void>;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState<AgentId | "">("");
  const [offset, setOffset] = useState(0);
  const [leaving, setLeaving] = useState<{ scope: string; provider: AgentId | ""; offset: number; data: Browse | undefined }>();
  const [chosen, setChosen] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmation, setConfirmation] = useState<{ entry: Entry; action: HistoryAction; plan: LaunchPlan }>();
  const [destination, setDestination] = useState<"tab" | "pane">("tab");
  const historyScope = JSON.stringify([engine.vaultId, space.id, checkoutRoot, query]);
  const historyInput = (category: AgentId | "", pageOffset: number) => ({ spaceId: space.id, checkoutRoot, allSpaces: false, query, filter: "all", provider: category || undefined, offset: pageOffset, limit: pageSize });
  const cachedPage = (category: AgentId | "", pageOffset: number) => qc.getQueryData<Browse>(queryKey(engine.vaultId, "homecli.history.local.list", historyInput(category, pageOffset)));
  const history = useCapability<Browse>("homecli.history.local.list", historyInput(provider, offset));
  const currentPage = history.data ?? cachedPage(provider, offset);
  const entry = currentPage?.entries.find(({ historyId }) => historyId === chosen);
  const preview = useCapability<Transcript>("homecli.history.local.read", { spaceId: space.id, checkoutRoot, ...(entry && reference(entry)) }, { enabled: !!entry });

  async function perform(action: () => Promise<void>) {
    setError(undefined);
    setBusy(true);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }

  function selectLaunch(item: Entry, action: HistoryAction) {
    const plan = planLaunch(reference(item), action);
    if (!plan) return;
    setDestination("tab");
    setConfirmation({ entry: item, action, plan });
  }

  function renderPanel(category: AgentId | "") {
    const active = category === provider;
    const outgoing = !active && leaving?.scope === historyScope && leaving.provider === category ? leaving : undefined;
    const pageOffset = active ? offset : (outgoing?.offset ?? 0);
    // Swiping previews cached results. Selecting a tab is what executes the category query.
    const data = active ? currentPage : (outgoing?.data ?? cachedPage(category, pageOffset));
    const loading = active ? history.isFetching : !data;
    return (
      <>
        {active && (error || history.isError) ? <p role="alert">{error ?? history.error?.message}</p> : null}
        {data && data.total > pageSize ? (
          <p role="status">
            共 {data.total} 条记录，显示第 {pageOffset + 1}–{pageOffset + data.entries.length} 条
          </p>
        ) : null}
        <ul className="homecli-history-rows" aria-busy={loading}>
          {data?.entries.map((item) => (
            <li key={item.historyId} className="homecli-history-list-row" data-row-actions="" data-testid="history-item">
              <Button
                variant="ghost"
                type="button"
                className="homecli-history-entry"
                aria-expanded={item.historyId === chosen}
                aria-label={`查看记录 ${item.title}`}
                data-testid="history-view"
                onClick={() => setChosen(item.historyId === chosen ? undefined : item.historyId)}
              >
                <AgentIcon id={item.provider} />
                <strong data-testid="history-title">{item.title}</strong>
                <Badge tone={item.partial ? "warning" : "success"}>{item.partial ? "部分" : "完整"}</Badge>
                <small title={item.cwd}>本机 · {agentById(item.provider)?.displayName}</small>
              </Button>
              <span className="homecli-history-tail">
                <time dateTime={item.updatedAt} title={new Date(item.updatedAt).toLocaleString("zh-CN")}>
                  {new Date(item.updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
                </time>
                <IconButton
                  icon={item.pinned ? PinOff : Pin}
                  label={item.pinned ? `取消固定 ${item.title}` : `固定会话 ${item.title}`}
                  aria-pressed={item.pinned}
                  controlSize="compact"
                  rowAction="on-interaction"
                  data-testid="history-pin"
                  disabled={!writable || busy}
                  onClick={() =>
                    void perform(async () => {
                      await engine.call("homecli.history.local.pin", { spaceId: space.id, checkoutRoot, ...reference(item), pinned: !item.pinned }, { write: true });
                      await qc.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && queryKey[1] === "homecli.history.local.list" });
                    })
                  }
                />
              </span>
            </li>
          ))}
        </ul>
        {loading && !data ? <p role="status">{active ? "正在扫描会话历史…" : "选择此分类后读取会话。"}</p> : null}
        {data && !data.entries.length ? <p role="status">当前 Space 没有匹配的会话。</p> : null}
        {data?.skipped ? <p data-testid="history-skipped">已跳过 {data.skipped} 个不可读取的记录。</p> : null}
        {(active || outgoing) && (pageOffset || data?.nextOffset != null) ? (
          <div className="row" role="group" aria-label="历史分页">
            <Button
              type="button"
              disabled={!pageOffset}
              onClick={() => {
                setOffset(Math.max(0, offset - pageSize));
                setChosen(undefined);
              }}
            >
              上一页
            </Button>
            <Button
              type="button"
              disabled={data?.nextOffset == null}
              onClick={() => {
                setOffset(data?.nextOffset ?? offset);
                setChosen(undefined);
              }}
            >
              下一页
            </Button>
          </div>
        ) : null}
        {active && entry ? (
          <div
            className="homecli-history-preview"
            data-testid="history-transcript"
            onKeyDown={(event) => {
              if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                event.stopPropagation();
                setChosen(undefined);
              }
            }}
          >
            <header className="homecli-tools-section-head">
              <strong>{entry.title}</strong>
            </header>
            <small title={entry.cwd}>
              {entry.cwd} · {entry.nativeSessionId}
            </small>
            {preview.isFetching ? <p role="status">正在读取原句…</p> : null}
            {preview.isError ? <p role="alert">{preview.error.message}</p> : null}
            {preview.data?.truncated ? <p role="status">仅有部分记录可读。</p> : null}
            <div className="homecli-history-transcript">
              {preview.data?.messages.slice(-12).map((message, index) => (
                <div key={index} data-testid="transcript-message" data-role={message.role}>
                  <strong>{message.role === "user" ? "你" : "助手"}</strong>
                  <div>{message.text}</div>
                </div>
              ))}
            </div>
            <div className="homecli-history-actions">
              {entry.active ? (
                <Button data-testid="history-locate" disabled={busy} onClick={() => void perform(() => onLocate(reference(entry)))}>
                  前往会话
                </Button>
              ) : (
                <Button variant="primary" data-testid="history-resume" disabled={busy || !canLaunch || !entry.canResume} title={entry.resumeBlocked ?? undefined} onClick={() => selectLaunch(entry, "resume")}>
                  在原目录恢复
                </Button>
              )}
              {entry.provider !== "agy" ? (
                <Button data-testid="history-fork" disabled={busy || !canLaunch || !entry.canFork} title={entry.forkBlocked ?? undefined} onClick={() => selectLaunch(entry, "fork")}>
                  分支为新会话
                </Button>
              ) : null}
            </div>
            {!entry.active && entry.resumeBlocked ? <small>{entry.resumeBlocked}</small> : null}
          </div>
        ) : null}
      </>
    );
  }

  return (
    <section className="homecli-history-section" aria-label="本机会话历史" data-testid="homecli-history">
      <HistoryFilters
        provider={provider}
        renderPanel={renderPanel}
        query={query}
        onProvider={(value) => {
          setLeaving({ scope: historyScope, provider, offset, data: currentPage });
          setProvider(value);
          setOffset(0);
          setChosen(undefined);
        }}
        onQuery={(value) => {
          setLeaving(undefined);
          setQuery(value);
          setOffset(0);
          setChosen(undefined);
        }}
      />
      <DialogPresence>
        {(presentation) =>
          confirmation ? (
            <Dialog
              {...presentation}
              title={confirmation.action === "resume" ? "恢复原会话" : "创建会话分支"}
              description={confirmation.entry.title}
              testId="history-launch"
              onClose={() => setConfirmation(undefined)}
              actions={
                <Button
                  variant="primary"
                  onClick={() => {
                    const run = confirmation.plan[destination];
                    setConfirmation(undefined);
                    if (run) void perform(run);
                  }}
                >
                  {confirmation.action === "resume" ? "恢复会话" : "创建分支"}
                </Button>
              }
            >
              <p>
                {space.name} · {confirmation.action === "fork" && confirmation.entry.provider === "pi" ? (checkoutRoot ?? space.root) : confirmation.entry.cwd}
              </p>
              <label>
                打开位置{" "}
                <Select value={destination} onChange={(event) => setDestination(event.currentTarget.value === "pane" ? "pane" : "tab")}>
                  <option value="tab">打开新标签页</option>
                  {confirmation.plan.pane ? <option value="pane">{confirmation.plan.paneLabel}</option> : null}
                </Select>
              </label>
            </Dialog>
          ) : null
        }
      </DialogPresence>
    </section>
  );
}

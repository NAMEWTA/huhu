import { KNOWLEDGE_LIMITS, type KnowledgeCapabilityInput, type KnowledgeCapabilityOutput, type KnowledgeRef } from "@huhu/contracts";
import { Badge, Banner, Button, CrossfadeSwitch, Dialog, EmptyState, Field, Segmented, Select } from "@huhu/ui";
import { createPlanIntentId, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { ArrowUpRight, Clock3, Filter, Search } from "lucide-react";
import { useId, useState } from "react";
import { TimeQueryField } from "./KnowledgeLifecycle.js";
import { KnowledgeFilter, MemoryStateBadge } from "./KnowledgeControls.js";

type Search = KnowledgeCapabilityOutput<"knowledge.search">;
type Session = KnowledgeCapabilityOutput<"knowledge.sessions.search">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Query = KnowledgeCapabilityInput<"knowledge.search">;
type View = Query["view"] | "sessions";

const corpora = { raw: "原文", wiki: "Wiki", memory: "记忆" };
const routes: Record<Search["route"]["reason"], string> = {
  explicit_view: "使用指定视图",
  exact_source: "命中准确原文",
  wiki_match: "使用现行 Wiki",
  memory_match: "命中已接纳记忆",
  wiki_stale: "Wiki 待更新，已回查原文",
  coverage_incomplete: "Wiki 覆盖不全，已回查原文",
  evidence_missing: "缺少可用证据，已回查原文",
  no_wiki: "暂无可用 Wiki",
};
const freshness = { current: "当前", stale: "过期", unknown: "未核实", pending: "待更新", missing: "缺少版本" };
const gaps = {
  pending_sources: "仍有来源待处理",
  parse_failed: "部分来源解析失败",
  unsupported_format: "部分格式未支持",
  truncated: "读取截断",
  source_unreachable: "来源不可达",
  check_budget: "已达到新鲜度核对预算",
  index_lag: "索引待追平",
  no_manifest: "未生成清单",
};
const sessionStatus = { exact: "窗口已核对", partial: "部分片段可用", truncated: "窗口已截断", missingSource: "来源不可达" };

export function KnowledgeReference({ reference, close, choose, open }: { reference: KnowledgeRef; close(): void; choose(ref: KnowledgeRef): void; open?: (path: string, locate?: string) => void }) {
  const result = useCapability<Read>("knowledge.read", { ref: reference, freshness: "allow_stale", budget: { maxBytes: 12000 } });
  const item = result.error ? undefined : result.data;
  return (
    <Dialog className="notes-kn-dialog" open wide title={item?.title ?? "准确版本"} ariaLabel="准确版本" onClose={close} actions={<Button onClick={close}>关闭</Button>}>
      <div className="notes-kn-stack">
        {result.error && <Banner tone="danger">{result.error.message}</Banner>}
        {result.isLoading && <p role="status">正在读取准确版本…</p>}
        {item && (
          <>
            <div className="notes-knowledge-memory-actions">
              <Badge tone="blue">{corpora[item.corpus]}</Badge>
              <Badge>{freshness[item.freshness.state]}</Badge>
              <code>{item.revision}</code>
              <span className="notes-kn-meta">{item.time.recordedAt.slice(0, 10)}</span>
            </div>
            {item.path && <p className="notes-wiki-path">{item.path}</p>}
            <blockquote className="notes-kn-quote notes-knowledge-memory-text">{item.content ?? "此版本的正文不可用。"}</blockquote>
            {item.truncated && <p className="notes-kn-meta">仅显示预算内的内容。</p>}
            <div className="notes-knowledge-memory-actions">
              {open && item.path && item.freshness.state !== "stale" && (
                <Button icon={ArrowUpRight} onClick={() => open(item.path!)}>
                  打开源文件
                </Button>
              )}
              {item.sourceRefs
                .filter((ref) => ref !== reference)
                .map((ref, index) => (
                  <Button key={ref} onClick={() => choose(ref)}>
                    打开证据 {index + 1}
                  </Button>
                ))}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

const lanes = { fts: "词法", vector: "向量", exact: "精确命中" };
const views: { value: View; label: string }[] = [
  { value: "auto", label: "auto" },
  { value: "raw", label: "原文" },
  { value: "wiki", label: "Wiki" },
  { value: "memory", label: "记忆" },
  { value: "sessions", label: "会话" },
];

export function KnowledgeSearch({ initialQuery, open }: { initialQuery?: string | undefined; open(path: string, locate?: string): void }) {
  const id = useId();
  const [term, setTerm] = useState(initialQuery ?? "");
  const [view, setView] = useState<View>("auto");
  const [project, setProject] = useState("");
  const [allowStale, setStale] = useState(false);
  const [effective, setEffective] = useState<string | null>(null);
  const [known, setKnown] = useState<string | null>(null);
  const [active, setActive] = useState<{ view: View; query: string; scope?: { projectId: string }; validAt?: string; knownAt?: string; freshness: Query["freshness"]; cursor?: string } | undefined>(
    initialQuery ? { query: initialQuery, view: "auto", freshness: "required" } : undefined,
  );
  const [selected, select] = useState<KnowledgeRef>();
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") {
      select(undefined);
      setActive(undefined);
    }
  });
  const normal = useCapability<Search>("knowledge.search", active, { enabled: !!active && active.view !== "sessions" });
  const history = useCapability<Session>("knowledge.sessions.search", active?.view === "sessions" ? { query: active.query, ...(active.scope && { scope: active.scope }), ...(active.cursor && { cursor: active.cursor }) } : {}, {
    enabled: active?.view === "sessions",
  });
  const data = active && active.view !== "sessions" && !normal.error ? normal.data : undefined;
  const sessions = active?.view === "sessions" && !history.error ? history.data : undefined;
  const error = active?.view === "sessions" ? history.error : active ? normal.error : null;
  const loading = active && (active.view === "sessions" ? history.isFetching : normal.isFetching);
  const next = data?.nextCursor ?? sessions?.nextCursor;
  // Document hits and session hits are siblings of one results surface: switching the view family cross-fades them.
  const resultView = active?.view === "sessions" ? "sessions" : "documents";
  const documentResults = (
    <>
      {loading && !data && (
        <div className="notes-kn-stack" role="status">
          <span className="notes-kn-meta">正在检索授权范围内的候选…</span>
          {[0, 1, 2].map((item) => (
            <div className="notes-kn-card" key={item}>
              <span className="hu-data-table-skeleton" />
              <span className="hu-data-table-skeleton" />
            </div>
          ))}
        </div>
      )}
      {data && (
        <>
          <div className="notes-kn-card" role="status">
            <div className="notes-knowledge-memory-actions">
              <strong>{routes[data.route.reason]}</strong>
              {data.route.used.map((used) => (
                <Badge key={used} tone="blue">
                  {corpora[used]}
                </Badge>
              ))}
              <span className="notes-kn-meta">{data.hits.length} 条命中</span>
            </div>
            <p className="notes-kn-meta">
              {[
                data.coverage.state === "complete" ? "覆盖完整" : gaps[data.coverage.reason],
                data.index.partial ? "索引待追平" : undefined,
                data.index.vector === "exact-cosine" ? "使用精确余弦计算" : data.index.vector !== "sqlite-vec" ? "使用词法检索" : undefined,
                data.index.relaxed ? "已放宽匹配" : undefined,
                data.budget.budgetExceeded ? "已达到读取预算" : undefined,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {data.hits.length ? (
            <ul className="notes-knowledge-search-results">
              {data.hits.map((hit) => (
                <li className="notes-kn-card" key={hit.ref}>
                  <div className="notes-knowledge-memory-actions">
                    <Badge tone="blue">{corpora[hit.corpus]}</Badge>
                    {hit.corpus === "memory" && <MemoryStateBadge item={hit} />}
                    <Badge tone={hit.freshness.state === "current" ? "success" : "warning"}>{freshness[hit.freshness.state]}</Badge>
                    <span className="notes-kn-meta">
                      {hit.time.validFrom?.slice(0, 10) ?? hit.time.recordedAt.slice(0, 10)}
                      {hit.time.validTo ? " 至 " + hit.time.validTo.slice(0, 10) : ""} · {hit.rootEvidenceIds.length} 条独立证据
                    </span>
                  </div>
                  <h3>
                    <Button variant="ghost" onClick={() => select(hit.ref)}>
                      {hit.title}
                    </Button>
                  </h3>
                  {hit.snippet && <blockquote className="notes-kn-quote notes-knowledge-memory-text">{hit.snippet}</blockquote>}
                  <div className="notes-knowledge-memory-actions">
                    <span className="notes-kn-meta">命中依据</span>
                    {hit.relevance.lanes.map((lane) => (
                      <Badge key={lane}>{lanes[lane]}</Badge>
                    ))}
                    {hit.sourceRefs[0] && (
                      <Button variant="ghost" icon={ArrowUpRight} onClick={() => select(hit.sourceRefs[0])}>
                        打开证据
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="没有匹配的知识" />
          )}
        </>
      )}
    </>
  );
  const sessionResults = (
    <>
      {loading && !sessions && (
        <div className="notes-kn-stack" role="status">
          <span className="notes-kn-meta">正在检索授权范围内的候选…</span>
          {[0, 1, 2].map((item) => (
            <div className="notes-kn-card" key={item}>
              <span className="hu-data-table-skeleton" />
              <span className="hu-data-table-skeleton" />
            </div>
          ))}
        </div>
      )}
      {sessions && (
        <>
          <Banner tone="blue">
            {sessionStatus[sessions.status]} · {sessions.sessions.length} 个会话
          </Banner>
          {sessions.sessions.length ? (
            <ul className="notes-knowledge-search-results">
              {sessions.sessions.map((session) => (
                <li className="notes-kn-card" key={session.sourceId}>
                  <h3>
                    {session.session.machine} · {session.session.sessionId}
                  </h3>
                  <p className="notes-kn-meta">
                    {sessionStatus[session.status]} · {session.updatedAt.slice(0, 10)}
                  </p>
                  {session.hits.map((hit) => (
                    <Button key={hit.ref} variant="ghost" onClick={() => select(hit.ref)}>
                      {hit.text}
                    </Button>
                  ))}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="没有可读的匹配会话" />
          )}
        </>
      )}
    </>
  );

  return (
    <div className="notes-wiki-content notes-kn-search">
      <form
        className="notes-kn-stack"
        aria-label="知识检索"
        onSubmit={(event) => {
          event.preventDefault();
          if (!term.trim()) return;
          select(undefined);
          const request = {
            view,
            query: term.trim(),
            ...(project.trim() && { scope: { projectId: project.trim() } }),
            ...(view !== "sessions" && effective && { validAt: effective }),
            ...(view !== "sessions" && known && { knownAt: known }),
            freshness: allowStale ? ("allow_stale" as const) : ("required" as const),
          };
          if (JSON.stringify(request) === JSON.stringify(active)) void (view === "sessions" ? history.refetch() : normal.refetch());
          setActive(request);
        }}
      >
        <div className="notes-kn-search-line">
          <div className="notes-kn-search-input">
            <Search size={15} aria-hidden />
            <input className="hu-input" id={id + "-term"} aria-label="知识查询" placeholder="检索知识…" type="search" required maxLength={8000} value={term} onChange={(event) => setTerm(event.target.value)} />
          </div>
          <Button variant="primary" type="submit">
            检索
          </Button>
        </div>
        <div className="notes-kn-toolbar">
          <KnowledgeFilter label="作用域" icon={Filter} active={!!project.trim()} value={{ project }} onApply={(next) => setProject(next.project)}>
            {(draft, patch) => (
              <Field label="项目" htmlFor={id + "-project"}>
                <input id={id + "-project"} className="hu-input" value={draft.project} onChange={(event) => patch({ project: event.target.value })} />
              </Field>
            )}
          </KnowledgeFilter>
          <Segmented<View> label="检索视图" value={view} options={views} onChange={setView} />
          {view !== "sessions" && (
            <>
              <label className="notes-kn-freshness">
                <span>新鲜度</span>
                <Select value={allowStale ? "allow_stale" : "required"} onChange={(event) => setStale(event.target.value === "allow_stale")}>
                  <option value="required">仅已核对的当前结论</option>
                  <option value="allow_stale">允许过期结论</option>
                </Select>
              </label>
              <KnowledgeFilter
                label="历史时点"
                icon={Clock3}
                active={!!(effective || known)}
                value={{ effective, known }}
                onApply={(next) => {
                  setEffective(next.effective);
                  setKnown(next.known);
                }}
              >
                {(draft, patch) => (
                  <>
                    <TimeQueryField label="生效时点" value={draft.effective} set={(value) => patch({ effective: value })} />
                    <TimeQueryField label="获知时点" value={draft.known} set={(value) => patch({ known: value })} />
                  </>
                )}
              </KnowledgeFilter>
            </>
          )}
        </div>
      </form>
      {error && <Banner tone="danger">{error.message}</Banner>}
      <CrossfadeSwitch className="notes-kn-results" paneClassName="notes-kn-results-pane" activeKey={resultView} panes={[{ key: resultView, node: resultView === "sessions" ? sessionResults : documentResults }]} />
      {active && next && (
        <Button
          onClick={() => {
            select(undefined);
            setActive({ ...active, cursor: next });
          }}
        >
          下一页
        </Button>
      )}
      {selected && <KnowledgeReference key={selected} reference={selected} close={() => select(undefined)} choose={select} open={open} />}
    </div>
  );
}

export function KnowledgeCore({ writable }: { writable: boolean }) {
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState<string>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selected, select] = useState<KnowledgeRef>();
  const cache = useQueryClient();
  const api = useEngine();
  const snapshot = useCapability<KnowledgeCapabilityOutput<"knowledge.context.get">>("knowledge.context.get", {}, { enabled: open });
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    setOpen(false);
    select(undefined);
    void cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.context.get"], refetchType: "none" });
  });
  const [evaluating, setEvaluating] = useState(false);
  async function evaluateCore() {
    if (evaluating) return;
    setEvaluating(true);
    setNotice("");
    setError("");
    try {
      const result = await api.call<KnowledgeCapabilityOutput<"knowledge.jobs.run">>("knowledge.jobs.run", { stage: "promote" }, { write: true, intentKey: createPlanIntentId() });
      if (result.state === "blocked") {
        setError({ "scheduler-unavailable": "自动化中心不可用", "model-unconfigured": "尚未配置知识模型", "plan-unavailable": "未配置整理计划", "stage-unavailable": "核心评估当前不可用" }[result.reason]);
      } else setNotice("已安排核心评估。完成后刷新核心上下文可查看结果。");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setEvaluating(false);
    }
  }

  async function remove(item: NonNullable<typeof snapshot.data>["items"][number]) {
    setBusy(item.id);
    setError("");
    setNotice("");
    try {
      await api.call("memory.core.remove", { ref: item.ref, expectedRevision: item.revision }, { write: true });
      select(undefined);
      await snapshot.refetch();
      void cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
      setNotice("已移出核心，记忆仍可检索。");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      void snapshot.refetch();
    } finally {
      setBusy(undefined);
    }
  }

  const data = open && !snapshot.error ? snapshot.data : undefined;
  const available = useCapability<Search>("knowledge.search", { view: "memory", query: "*", limit: 20 }, { enabled: !!data });
  const candidates = available.error
    ? []
    : (available.data?.hits.filter((item) => item.trust.status === "active" && item.trust.confirmed && item.trust.epistemic !== "disputed" && item.evidenceStatus === "verified" && !data?.items.some(({ id }) => id === item.id)) ?? []);
  const bytes = data ? new TextEncoder().encode(data.items.map((item) => JSON.stringify(item)).join("")).length : 0;
  const tokens = data && ("estimatedTokens" in data.tokens ? "估算 " + data.tokens.estimatedTokens : String(data.tokens.tokenCount));
  return (
    <section aria-label="核心 L0" className="notes-wiki-content">
      <header className="notes-kn-toolbar">
        <h2>核心 L0</h2>
        <div className="notes-kn-toolbar-end">
          <Button
            onClick={() => {
              if (open) void snapshot.refetch();
              setOpen(true);
            }}
          >
            刷新核心上下文
          </Button>
        </div>
      </header>
      {(error || (snapshot.error && open)) && <p role="alert">{error || snapshot.error?.message}</p>}
      <p role="status">{notice}</p>
      {data && (
        <>
          <div className="notes-kn-budgets">
            <div className="notes-kn-budget">
              <div className="notes-kn-budget-head">
                <span>Token 预算</span>
                <strong>
                  {tokens} / {KNOWLEDGE_LIMITS.coreTokens}
                </strong>
              </div>
              <progress value={"estimatedTokens" in data.tokens ? data.tokens.estimatedTokens : data.tokens.tokenCount} max={KNOWLEDGE_LIMITS.coreTokens} aria-label="核心上下文 token 用量" />
            </div>
            <div className="notes-kn-budget">
              <div className="notes-kn-budget-head">
                <span>字节预算</span>
                <strong>
                  {bytes} / {KNOWLEDGE_LIMITS.coreBytes}
                </strong>
              </div>
              <progress value={bytes} max={KNOWLEDGE_LIMITS.coreBytes} aria-label="核心上下文字节用量" />
            </div>
          </div>
          <p className="notes-kn-meta">L0 只放高价值、稳定、可信的小摘要；超预算按整条裁剪，不截半条事实。</p>
          <h3>常驻条目</h3>
          {data.omittedCount > 0 && <p>{data.omittedCount} 条在当前预算之外。</p>}
          {!data.items.length && <EmptyState title="没有可用核心记忆" />}
          {data.items.length > 0 && (
            <ul className="notes-kn-core-list" aria-label="常驻条目">
              {data.items.map((item) => (
                <li key={item.ref}>
                  <Button variant="ghost" className="notes-kn-core-title" title={item.summary && item.summary !== item.title ? item.summary : item.title} onClick={() => select(item.ref)}>
                    {item.title}
                  </Button>
                  <span className="notes-kn-meta">已确认 · {item.rootEvidenceIds.length} 条独立证据</span>
                  {writable && item.contentKind === "memory" && (
                    <Button disabled={!!busy} loading={busy === item.id} onClick={() => void remove(item)}>
                      移出核心
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="notes-kn-core-candidates-head">
            <h3>可晋升的候选</h3>
            {writable && candidates.length > 0 && (
              <Button loading={evaluating} onClick={() => void evaluateCore()}>
                评估晋升
              </Button>
            )}
          </div>
          {candidates.length ? (
            <ul className="notes-kn-core-list" aria-label="可晋升的候选">
              {candidates.map((item) => (
                <li key={item.ref}>
                  <Button variant="ghost" className="notes-kn-core-title" title={item.title} onClick={() => select(item.ref)}>
                    {item.title}
                  </Button>
                  <span className="notes-kn-meta">已确认 · 来源可信 · 预算允许</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="notes-kn-meta">当前范围无已核证据的条目。候选、争议、不可信或系统来源的条目永不自动进入 L0；整理计划根据复用情况、来源和预算决定是否晋升。</p>
          )}
        </>
      )}
      {selected && <KnowledgeReference key={selected} reference={selected} close={() => select(undefined)} choose={select} />}
    </section>
  );
}

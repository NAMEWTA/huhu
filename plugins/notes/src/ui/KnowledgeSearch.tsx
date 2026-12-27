import type { KnowledgeCapabilityInput, KnowledgeCapabilityOutput, KnowledgeRef } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  DialogPresence,
  type DialogPresentation,
  Badge,
  Banner,
  Button,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  Field,
  SearchBox,
  Segmented,
  Select,
} from "@huhu/ui";
import {
  useWorkbenchTimeZone,
  createPlanIntentId,
  queryKey,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
} from "@huhu/workbench";
import { ArrowUpRight, Clock3, Filter } from "lucide-react";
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
  wiki_match: "使用现行 Wiki",
  memory_match: "命中已接纳记忆",
  mixed_match: "命中 Wiki 与记忆",
  no_match: "没有匹配项",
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
  no_manifest: "尚未生成 Wiki",
};
const sessionStatus = {
  exact: "窗口已核对",
  partial: "部分片段可用",
  truncated: "窗口已截断",
  missingSource: "来源不可达",
};

type Target = { ref: KnowledgeRef; historical?: boolean | undefined; cursor?: string | undefined };

export function KnowledgeReference({
  presentation,
  reference,
  historical = false,
  close,
  open,
}: {
  reference: KnowledgeRef;
  historical?: boolean | undefined;
  close(): void;
  open?: (path: string, locate?: string) => void;
} & { presentation?: DialogPresentation }) {
  const { zone } = useWorkbenchTimeZone();
  const [trail, setTrail] = useState<Target[]>([{ ref: reference, historical }]);
  const target = trail.at(-1)!;
  const result = useCapability<Read>("knowledge.read", {
    ref: target.ref,
    freshness: target.historical ? "allow_stale" : "required",
    ...(target.cursor && { cursor: target.cursor }),
    budget: { maxBytes: 12000 },
  });
  const item = result.error || result.isFetching ? undefined : result.data;
  const readOnly = !!(target.historical || item?.historical || item?.freshness.state === "stale");
  const push = (next: Target) => setTrail([...trail, next]);
  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      wide
      title={item?.title ?? "准确版本"}
      ariaLabel="准确版本"
      onClose={close}
      actions={
        <>
          {trail.length > 1 && <Button onClick={() => setTrail(trail.slice(0, -1))}>返回上一条</Button>}
          <Button onClick={close}>关闭</Button>
        </>
      }
    >
      <div className="notes-kn-stack">
        {result.error && <p role="alert">{result.error.message} 请关闭后重新检索。</p>}
        {result.isFetching && <p role="status">正在读取准确版本…</p>}
        {item && (
          <>
            <div className="notes-knowledge-memory-actions">
              <Badge tone="blue">{corpora[item.corpus]}</Badge>
              {readOnly ? (
                <Badge tone="warning">历史修订 · 只读</Badge>
              ) : (
                <Badge>{freshness[item.freshness.state]}</Badge>
              )}
              <code>{item.revision}</code>
              <span className="notes-kn-meta">获知于 {formatVaultInstant(item.time.recordedAt, zone)}</span>
            </div>
            {item.path && <p className="notes-wiki-path">{item.path}</p>}
            <blockquote className="notes-kn-quote notes-knowledge-memory-text">
              {item.content ?? "此版本的正文不可用。"}
            </blockquote>
            {item.truncated && (
              <p role="status" className="notes-kn-meta">
                仅显示预算内的内容。
              </p>
            )}
            <div className="notes-knowledge-memory-actions">
              {item.nextCursor && (
                <Button onClick={() => push({ ...target, cursor: item.nextCursor })}>继续读取</Button>
              )}
              {open && item.path && !readOnly && item.freshness.state === "current" && (
                <Button
                  icon={ArrowUpRight}
                  onClick={() => {
                    close();
                    open(item.path!);
                  }}
                >
                  打开源文件
                </Button>
              )}
              {item.sourceRefs
                .filter((ref) => !trail.some((entry) => entry.ref === ref))
                .map((ref, index) => (
                  <Button key={ref} onClick={() => push({ ref, historical: readOnly })}>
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

const lanes = { fts: "词法", exact: "精确命中" };
const views: { value: View; label: string }[] = [
  { value: "auto", label: "Wiki 与记忆" },
  { value: "raw", label: "原文" },
  { value: "wiki", label: "Wiki" },
  { value: "memory", label: "记忆" },
  { value: "sessions", label: "会话" },
];

type SearchRequest = {
  view: View;
  query: string;
  scope?: { projectId: string };
  validAt?: string;
  knownAt?: string;
  freshness: Query["freshness"];
  cursor?: string;
};

// The engine orders and deduplicates the complete visible result before slicing it into pages.
export function visibleHits(data: Search, view: Query["view"]) {
  return data.hits.filter((hit) => {
    if (hit.trust.status !== "active" && !(hit.historical && hit.trust.status === "superseded")) return false;
    return view === "auto" ? hit.corpus !== "raw" : hit.corpus === view;
  });
}

export function SearchStatus({ data, count }: { data: Search; count: number }) {
  const wiki = data.route.requested === "auto" || data.route.requested === "wiki";
  const historical = data.hits.some((hit) => hit.historical);
  return (
    <div className="notes-kn-card" role="status">
      <div className="notes-knowledge-memory-actions">
        <strong>{historical ? "按历史修订检索" : routes[data.route.reason]}</strong>
        {data.route.used.map((used) => (
          <Badge key={used} tone="blue">
            {corpora[used]}
          </Badge>
        ))}
        <span className="notes-kn-meta">本页 {count} 条命中</span>
      </div>
      <p className="notes-kn-meta">
        {[
          wiki && data.freshness.state === "stale" ? "Wiki 待更新" : undefined,
          wiki && data.freshness.state === "unknown" ? "Wiki 新鲜度未核实" : undefined,
          data.coverage.state === "complete" ? "覆盖完整" : gaps[data.coverage.reason],
          data.index.partial ? "索引待追平" : undefined,
          data.index.relaxed ? "已放宽匹配" : undefined,
          data.budget.budgetExceeded ? "已达到读取上限，请缩小范围" : undefined,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {data.coverage.state !== "complete" && data.coverage.gaps.map(({ reason }, index) => <p key={index}>{reason}</p>)}
      {wiki && (!count || data.coverage.state !== "complete") && <p>如需核对原件，请选择「原文」后重新检索。</p>}
    </div>
  );
}

function DocumentResults({ data, view, select }: { data: Search; view: Query["view"]; select(target: Target): void }) {
  const { zone } = useWorkbenchTimeZone();
  const hits = visibleHits(data, view);
  return (
    <section className="notes-kn-stack" aria-label={(view === "auto" ? "Wiki 与记忆" : corpora[view]) + "检索结果"}>
      <SearchStatus data={data} count={hits.length} />
      {hits.length ? (
        <ul className="notes-knowledge-search-results">
          {hits.map((hit) => (
            <li className="notes-kn-card" key={hit.ref}>
              <div className="notes-knowledge-memory-actions">
                <Badge tone="blue">{corpora[hit.corpus]}</Badge>
                {hit.corpus === "memory" && <MemoryStateBadge item={hit} />}
                {hit.historical && <Badge tone="warning">历史修订 · 只读</Badge>}
                {hit.corpus === "wiki" && hit.trust.epistemic === "disputed" && <Badge tone="warning">争议</Badge>}
                <Badge tone={hit.freshness.state === "current" ? "success" : "warning"}>
                  {freshness[hit.freshness.state]}
                </Badge>
                <span className="notes-kn-meta">
                  {formatVaultInstant(hit.time.validFrom ?? hit.time.recordedAt, zone)}
                  {hit.time.validTo ? " 至 " + formatVaultInstant(hit.time.validTo, zone) : ""} ·{" "}
                  {hit.rootEvidenceIds.length} 条独立证据
                </span>
              </div>
              <h3>
                <Button
                  variant="ghost"
                  onClick={() =>
                    select({ ref: hit.ref, historical: hit.historical || hit.freshness.state === "stale" })
                  }
                >
                  {hit.title}
                </Button>
              </h3>
              {hit.snippet && (
                <blockquote className="notes-kn-quote notes-knowledge-memory-text">{hit.snippet}</blockquote>
              )}
              <div className="notes-knowledge-memory-actions">
                <span className="notes-kn-meta">命中依据</span>
                {hit.relevance.lanes.map((lane) => (
                  <Badge key={lane}>{lanes[lane]}</Badge>
                ))}
                {hit.sourceRefs[0] && (
                  <Button
                    variant="ghost"
                    icon={ArrowUpRight}
                    onClick={() =>
                      select({ ref: hit.sourceRefs[0]!, historical: hit.historical || hit.freshness.state === "stale" })
                    }
                  >
                    打开证据
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={
            data.budget.budgetExceeded
              ? "本次预算内没有可显示的结果"
              : data.coverage.state === "complete"
                ? "没有匹配的知识"
                : "当前可用范围内没有匹配项"
          }
        />
      )}
    </section>
  );
}

export function KnowledgeSearch({
  initialQuery,
  visible = true,
  open,
}: {
  initialQuery?: string | undefined;
  visible?: boolean;
  open(path: string, locate?: string): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const id = useId();
  const [term, setTerm] = useState(initialQuery ?? "");
  const [view, setView] = useState<View>("auto");
  const [project, setProject] = useState("");
  const [allowStale, setStale] = useState(false);
  const [effective, setEffective] = useState<string | null>(null);
  const [known, setKnown] = useState<string | null>(null);
  const [active, setActive] = useState<SearchRequest | undefined>(
    initialQuery?.trim() && initialQuery.trim() !== "*"
      ? { view: "auto", query: initialQuery.trim(), freshness: "required" }
      : undefined,
  );
  const [selected, select] = useState<Target>();
  const [invalid, setInvalid] = useState(initialQuery?.trim() === "*");
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") {
      select(undefined);
      setActive(undefined);
      setInvalid(false);
    }
  });
  const history = useCapability<Session>(
    "knowledge.sessions.search",
    active?.view === "sessions"
      ? {
          query: active.query,
          ...(active.scope && { scope: active.scope }),
          ...(active.cursor && { cursor: active.cursor }),
        }
      : {},
    {
      enabled: visible && active?.view === "sessions",
    },
  );
  const documents = useCapability<Search>("knowledge.search", active?.view === "sessions" ? {} : active, {
    enabled: visible && !!active && active.view !== "sessions",
  });
  const current = active?.view === "sessions" ? history : documents;
  const loading = !!active && current.isFetching;
  const error = active && current.error;
  const sessions = active?.view === "sessions" && !error && !loading ? history.data : undefined;
  const data = active && active.view !== "sessions" && !error && !loading ? documents.data : undefined;
  const next = sessions?.nextCursor ?? data?.nextCursor;
  function turn(cursor?: string) {
    if (!active) return;
    const { cursor: _old, ...request } = active;
    select(undefined);
    setActive(cursor ? { ...request, cursor } : request);
  }
  const resultView = active?.view ?? "idle";
  const sessionResults = (
    <>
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
                    {sessionStatus[session.status]} · {formatVaultInstant(session.updatedAt, zone)}
                  </p>
                  {session.hits.map((hit) => (
                    <Button key={hit.ref} variant="ghost" onClick={() => select({ ref: hit.ref })}>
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
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229))
            event.preventDefault();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!visible || !term.trim()) return;
          select(undefined);
          if (term.trim() === "*" && (view === "raw" || view === "auto")) {
            setInvalid(true);
            setActive(undefined);
            return;
          }
          setInvalid(false);
          const request: SearchRequest = {
            view,
            query: term.trim(),
            ...(project.trim() && { scope: { projectId: project.trim() } }),
            ...(view !== "sessions" && effective && { validAt: effective }),
            ...(view !== "sessions" && known && { knownAt: known }),
            freshness: view === "wiki" && allowStale ? "allow_stale" : "required",
          };
          if (JSON.stringify(request) === JSON.stringify(active)) void current.refetch();
          setActive(request);
        }}
      >
        <div className="notes-kn-search-line">
          <div className="notes-kn-search-input">
            <SearchBox
              id={id + "-term"}
              label="知识查询"
              placeholder="检索知识…"
              type="search"
              required
              maxLength={8000}
              value={term}
              onChange={(value) => {
                setInvalid(false);
                setTerm(value);
              }}
            />
          </div>
          <Button variant="primary" type="submit">
            检索
          </Button>
        </div>
        <div className="notes-kn-toolbar">
          <KnowledgeFilter
            label="作用域"
            icon={Filter}
            active={!!project.trim()}
            value={{ project }}
            onApply={(next) => setProject(next.project)}
          >
            {(draft, patch) => (
              <Field label="项目" htmlFor={id + "-project"}>
                <input
                  id={id + "-project"}
                  className="hu-input"
                  value={draft.project}
                  onChange={(event) => patch({ project: event.target.value })}
                />
              </Field>
            )}
          </KnowledgeFilter>
          <Segmented<View>
            label="检索视图"
            value={view}
            options={views}
            onChange={(value) => {
              setInvalid(false);
              setView(value);
            }}
          />
          {view !== "sessions" && (
            <>
              {view === "wiki" && (
                <label className="notes-kn-freshness">
                  <span>新鲜度</span>
                  <Select
                    value={allowStale ? "allow_stale" : "required"}
                    onChange={(event) => setStale(event.target.value === "allow_stale")}
                  >
                    <option value="required">仅已核对的当前结论</option>
                    <option value="allow_stale">允许过期结论</option>
                  </Select>
                </label>
              )}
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
                    <TimeQueryField
                      label="当时有效"
                      value={draft.effective}
                      set={(value) => patch({ effective: value })}
                    />
                    <TimeQueryField label="记录时间" value={draft.known} set={(value) => patch({ known: value })} />
                  </>
                )}
              </KnowledgeFilter>
            </>
          )}
        </div>
      </form>
      {invalid && <p role="alert">列举全部条目时，请选择 Wiki 或记忆。</p>}
      {error && <p role="alert">{error.message} 请重新检索。</p>}
      <CrossfadeSwitch
        key={active ? "search" : "idle"}
        className="notes-kn-results"
        paneClassName="notes-kn-results-pane"
        activeKey={resultView}
        panes={[
          {
            key: resultView,
            node: (
              <>
                {loading && !sessions && (
                  <p className="notes-kn-meta" role="status">
                    正在检索授权范围内的候选…
                  </p>
                )}
                {active?.view === "sessions"
                  ? sessionResults
                  : active && data && <DocumentResults data={data} view={active.view} select={select} />}
              </>
            ),
          },
        ]}
      />
      {(active?.cursor || next) && (
        <div className="notes-kn-toolbar">
          {active?.cursor && <Button onClick={() => turn()}>返回第一页</Button>}
          {next && <Button onClick={() => turn(next)}>下一页</Button>}
        </div>
      )}
      <DialogPresence>
        {(presentation) =>
          selected && (
            <KnowledgeReference
              presentation={presentation}
              key={selected.ref}
              reference={selected.ref}
              historical={selected.historical}
              close={() => select(undefined)}
              open={open}
            />
          )
        }
      </DialogPresence>
    </div>
  );
}

export function KnowledgeCore({ writable, visible = true }: { writable: boolean; visible?: boolean }) {
  const [open, setOpen] = useState(true);
  const [cursor, setCursor] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selected, select] = useState<KnowledgeRef>();
  const cache = useQueryClient();
  const api = useEngine();
  const snapshot = useCapability<KnowledgeCapabilityOutput<"knowledge.context.get">>(
    "knowledge.context.get",
    {},
    { enabled: visible && open },
  );
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    setOpen(false);
    setCursor(undefined);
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
      const result = await api.call<KnowledgeCapabilityOutput<"knowledge.jobs.run">>(
        "knowledge.jobs.run",
        { stage: "promote" },
        { write: true, intentKey: createPlanIntentId() },
      );
      if (result.state === "blocked") {
        setError(
          {
            "scheduler-unavailable": "自动化中心不可用",
            "model-unconfigured": "尚未配置知识模型",
            "plan-unavailable": "未配置整理计划",
            "stage-unavailable": "核心评估当前不可用",
          }[result.reason],
        );
      } else setNotice("已安排核心评估。完成后刷新核心记忆可查看结果。");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setEvaluating(false);
    }
  }

  async function remove(item: NonNullable<typeof snapshot.data>["items"][number]) {
    const refresh = () =>
      cache.invalidateQueries({ queryKey: queryKey(api.vaultId, "knowledge.context.get"), exact: true });
    setBusy(item.id);
    setError("");
    setNotice("");
    try {
      await api.call("memory.core.remove", { ref: item.ref, expectedRevision: item.revision }, { write: true });
      select(undefined);
      await refresh();
      void cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
      setNotice("已移出核心，记忆仍可检索。");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      void refresh();
    } finally {
      setBusy(undefined);
    }
  }

  const data = open && !snapshot.error ? snapshot.data : undefined;
  const available = useCapability<Search>(
    "knowledge.search",
    { view: "memory", query: "*", limit: 20, ...(cursor && { cursor }) },
    { enabled: visible && writable && !!data },
  );
  const candidates = available.error
    ? []
    : (available.data?.hits.filter(
        (item) =>
          item.trust.status === "active" &&
          item.trust.confirmed &&
          item.trust.epistemic !== "disputed" &&
          item.evidenceStatus === "verified" &&
          !data?.items.some(({ id }) => id === item.id),
      ) ?? []);
  return (
    <section aria-label="核心记忆" className="notes-wiki-content">
      <header className="notes-kn-toolbar">
        <h2>核心记忆</h2>
        <div className="notes-kn-toolbar-end">
          <Button
            onClick={() => {
              if (visible && open) void snapshot.refetch();
              setOpen(true);
            }}
          >
            刷新核心记忆
          </Button>
        </div>
      </header>
      {(error || (snapshot.error && open)) && <p role="alert">{error || snapshot.error?.message}</p>}
      <p role="status">{notice}</p>
      {data && (
        <>
          <p className="notes-kn-meta">这里仅显示标题和用途。选中条目可读取正文。超出预算时按整条省略。</p>
          <h3>常驻条目</h3>
          {data.omittedCount > 0 && <p>{data.omittedCount} 条在当前预算之外。</p>}
          {!data.items.length && <EmptyState title="没有可用核心记忆" />}
          {data.items.length > 0 && (
            <ul className="notes-kn-core-list" aria-label="常驻条目">
              {data.items.map((item) => (
                <li key={item.ref}>
                  <Button
                    variant="ghost"
                    layout="item"
                    controlSize="compact"
                    title={item.summary || item.title}
                    onClick={() => select(item.ref)}
                  >
                    <span>{item.title}</span>
                  </Button>
                  <span className="notes-kn-meta">
                    {item.summary && item.summary + " · "}
                    {item.rootEvidenceIds.length} 条独立证据
                  </span>
                  {writable && item.contentKind === "memory" && (
                    <Button disabled={!!busy} loading={busy === item.id} onClick={() => void remove(item)}>
                      移出核心
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {writable && (
            <>
              <div className="notes-kn-core-candidates-head">
                <h3>可晋升的候选</h3>
                {candidates.length > 0 && (
                  <Button loading={evaluating} onClick={() => void evaluateCore()}>
                    评估晋升
                  </Button>
                )}
              </div>
              {available.error && <p role="alert">{available.error.message}</p>}
              {available.isLoading && <p role="status">正在读取可晋升的记忆…</p>}
              {candidates.length ? (
                <ul className="notes-kn-core-list" aria-label="可晋升的候选">
                  {candidates.map((item) => (
                    <li key={item.ref}>
                      <Button
                        variant="ghost"
                        layout="item"
                        controlSize="compact"
                        title={item.title}
                        onClick={() => select(item.ref)}
                      >
                        <span>{item.title}</span>
                      </Button>
                      <span className="notes-kn-meta">已确认 · 来源可信 · 预算允许</span>
                    </li>
                  ))}
                </ul>
              ) : (
                !available.error &&
                !available.isLoading && (
                  <p className="notes-kn-meta">本页没有符合条件的条目。整理计划会核对使用情况、来源和预算。</p>
                )
              )}
              <div className="notes-kn-toolbar">
                {cursor && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
                {!available.error && available.data?.nextCursor && (
                  <Button onClick={() => setCursor(available.data?.nextCursor)}>下一页</Button>
                )}
              </div>
            </>
          )}
        </>
      )}
      <DialogPresence>
        {(presentation) =>
          visible &&
          selected && (
            <KnowledgeReference
              presentation={presentation}
              key={selected}
              reference={selected}
              close={() => select(undefined)}
            />
          )
        }
      </DialogPresence>
    </section>
  );
}

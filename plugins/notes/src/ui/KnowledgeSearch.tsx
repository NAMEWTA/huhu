import { KNOWLEDGE_LIMITS, type KnowledgeCapabilityInput, type KnowledgeCapabilityOutput, type KnowledgeRef } from "@huhu/contracts";
import { Button, EmptyState, Field, Select } from "@huhu/ui";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useEffect, useId, useRef, useState } from "react";
import { TimeQueryField } from "./KnowledgeLifecycle.js";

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

export function KnowledgeReference({ reference, close, choose }: { reference: KnowledgeRef; close(): void; choose(ref: KnowledgeRef): void }) {
  const result = useCapability<Read>("knowledge.read", { ref: reference, freshness: "allow_stale", budget: { maxBytes: 12000 } });
  const item = result.error ? undefined : result.data;
  return (
    <aside className="notes-knowledge-memory-detail" aria-label="准确版本">
      <header>
        <h3>{item?.title ?? "准确版本"}</h3>
        <Button onClick={close}>关闭</Button>
      </header>
      {result.error && <p role="alert">{result.error.message}</p>}
      {item && (
        <>
          <p>
            {corpora[item.corpus]} · {item.revision} · {freshness[item.freshness.state]} · {item.time.recordedAt.slice(0, 10)}
          </p>
          {item.path && <p className="notes-wiki-path">{item.path}</p>}
          <p className="notes-knowledge-memory-text">{item.content ?? "此版本的正文不可用。"}</p>
          {item.truncated && <p>仅显示预算内的内容。</p>}
          {!!item.sourceRefs.length && (
            <div className="notes-knowledge-memory-actions">
              {item.sourceRefs
                .filter((ref) => ref !== reference)
                .map((ref, index) => (
                  <Button key={ref} onClick={() => choose(ref)}>
                    打开证据 {index + 1}
                  </Button>
                ))}
            </div>
          )}
        </>
      )}
    </aside>
  );
}

export function KnowledgeSearch({ agent = false, initialQuery, openGateway }: { agent?: boolean; initialQuery?: string | undefined; openGateway?(): void }) {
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
  const [describing, setDescribing] = useState(false);
  const [context, setContext] = useState<KnowledgeCapabilityOutput<"knowledge.context.get">>();
  const [contextError, setContextError] = useState("");
  const engine = useEngine();
  const contextRequest = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => contextRequest.current?.abort(), []);
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") {
      select(undefined);
      setActive(undefined);
      setDescribing(false);
      contextRequest.current?.abort();
      setContext(undefined);
    }
  });
  const describe = useCapability<KnowledgeCapabilityOutput<"knowledge.describe">>("knowledge.describe", {}, { enabled: agent && describing });
  const normal = useCapability<Search>("knowledge.search", active?.view !== "sessions" ? active : undefined, { enabled: Boolean(active && active.view !== "sessions") });
  const history = useCapability<Session>("knowledge.sessions.search", active?.view === "sessions" ? { query: active.query, ...(active.scope && { scope: active.scope }), ...(active.cursor && { cursor: active.cursor }) } : undefined, {
    enabled: active?.view === "sessions",
  });
  const data = active && active.view !== "sessions" && !normal.error ? normal.data : undefined;
  const sessions = active?.view === "sessions" && !history.error ? history.data : undefined;
  const error = active?.view === "sessions" ? history.error : active ? normal.error : null;
  const next = data?.nextCursor ?? sessions?.nextCursor;

  async function previewContext() {
    contextRequest.current?.abort();
    const request = new AbortController();
    contextRequest.current = request;
    setContext(undefined);
    setContextError("");
    try {
      const snapshot = await engine.call<KnowledgeCapabilityOutput<"knowledge.context.get">>("knowledge.context.get", { maxTokens: 512, maxBytes: 4096 }, { signal: request.signal });
      if (!request.signal.aborted) setContext(snapshot);
    } catch (failure) {
      if (!request.signal.aborted) setContextError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  return (
    <div className="notes-knowledge-memory-grid">
      <div>
        {agent && (
          <section aria-label="Agent 接入" className="notes-knowledge-notes-section">
            <div className="notes-knowledge-memory-actions">
              {openGateway && <Button onClick={openGateway}>打开能力网关</Button>}
              <Button onClick={() => setDescribing(true)}>诊断当前范围</Button>
              <Button onClick={() => void previewContext()}>试取有限上下文</Button>
            </div>
            <p>
              CLI 用 <code>huhu --skill</code> 读取指南。MCP 配置、工具开放与令牌在能力网关管理。
            </p>
            <p>核对范围 → 取有限上下文 → 检索 → 读命中 → 核对证据</p>
            {describing && describe.error && <p role="alert">{describe.error.message}</p>}
            {describing && !describe.error && describe.data && (
              <p>
                协议版本 {describe.data.contractVersion} · {describe.data.collections.length} 个可用范围 · 模型 {describe.data.model === "configured" ? "已配置" : "不可用"} · 索引 {describe.data.index.partial ? "待追平" : "已就绪"}
              </p>
            )}
            {contextError && <p role="alert">{contextError}</p>}
            {context && (
              <p role="status">
                已取得 {context.items.length} 条上下文 · 截止 {context.expiresAt}。模型请求前核对快照和授权代次。
              </p>
            )}
          </section>
        )}
        <form
          className="notes-knowledge-filters"
          onSubmit={(event) => {
            event.preventDefault();
            if (!term.trim()) return;
            select(undefined);
            setActive({
              view,
              query: term.trim(),
              ...(project.trim() && { scope: { projectId: project.trim() } }),
              ...(effective && { validAt: effective }),
              ...(known && { knownAt: known }),
              freshness: allowStale ? "allow_stale" : "required",
            });
          }}
        >
          <Field label="知识查询" htmlFor={id + "-term"}>
            <input id={id + "-term"} type="search" className="hu-input" required maxLength={8000} value={term} onChange={(event) => setTerm(event.target.value)} />
          </Field>
          <Field label="检索视图" htmlFor={id + "-view"}>
            <Select id={id + "-view"} value={view} onChange={(event) => setView(event.target.value as View)}>
              <option value="auto">自动</option>
              <option value="raw">原文</option>
              <option value="wiki">Wiki</option>
              <option value="memory">记忆</option>
              <option value="sessions">会话</option>
            </Select>
          </Field>
          <Field label="项目" htmlFor={id + "-project"}>
            <input id={id + "-project"} className="hu-input" value={project} onChange={(event) => setProject(event.target.value)} />
          </Field>
          {view !== "sessions" && (
            <details>
              <summary>新鲜度与历史时点</summary>
              <div className="notes-knowledge-fields">
                <TimeQueryField label="生效时点" value={effective} set={setEffective} />
                <TimeQueryField label="获知时点" value={known} set={setKnown} />
                <label>
                  <input type="checkbox" checked={allowStale} onChange={(event) => setStale(event.target.checked)} /> 可查看旧版本
                </label>
              </div>
            </details>
          )}
          <Button variant="primary" type="submit">
            检索
          </Button>
        </form>
        {error && <p role="alert">{error.message}</p>}
        {data && (
          <>
            <p role="status">
              {routes[data.route.reason]}
              {data.route.used.length ? " · " + data.route.used.map((used) => corpora[used]).join(" / ") : ""} · {data.hits.length} 条命中
            </p>
            {data.coverage.state !== "complete" && <p>{gaps[data.coverage.reason]}</p>}
            {data.index.partial && <p>索引待追平。</p>}
            {data.index.vector !== "sqlite-vec" && (
              <p>
                {data.index.vector === "exact-cosine" ? "使用精确余弦计算" : "使用词法检索"}
                {data.index.relaxed && " · 已放宽匹配"}
              </p>
            )}
            {data.budget.budgetExceeded && <p>已达到读取预算。</p>}
            <ul className="notes-knowledge-search-results">
              {data.hits.map((hit) => (
                <li key={hit.ref}>
                  <Button variant="ghost" onClick={() => select(hit.ref)}>
                    {hit.title}
                  </Button>
                  <small>
                    {corpora[hit.corpus]} · {freshness[hit.freshness.state]} · {hit.time.validFrom?.slice(0, 10) ?? hit.time.recordedAt.slice(0, 10)} · {hit.rootEvidenceIds.length} 条独立证据
                  </small>
                  {hit.snippet && <p className="notes-knowledge-memory-text">{hit.snippet}</p>}
                </li>
              ))}
            </ul>
            {!data.hits.length && <EmptyState title="没有匹配的知识" />}
          </>
        )}
        {sessions && (
          <>
            <p role="status">
              {sessionStatus[sessions.status]} · {sessions.sessions.length} 个会话
            </p>
            <ul className="notes-knowledge-search-results">
              {sessions.sessions.map((session) => (
                <li key={session.sourceId}>
                  <h4>
                    {session.session.machine} · {session.session.sessionId}
                  </h4>
                  <small>
                    {sessionStatus[session.status]} · {session.updatedAt.slice(0, 10)}
                  </small>
                  {session.hits.map((hit) => (
                    <p key={hit.ref}>
                      <Button variant="ghost" onClick={() => select(hit.ref)}>
                        {hit.text}
                      </Button>
                    </p>
                  ))}
                </li>
              ))}
            </ul>
            {!sessions.sessions.length && <EmptyState title="没有可读的匹配会话" />}
          </>
        )}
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
      </div>
      {selected && <KnowledgeReference key={selected} reference={selected} close={() => select(undefined)} choose={select} />}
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
  const tokens = data && ("estimatedTokens" in data.tokens ? "估算 " + data.tokens.estimatedTokens : String(data.tokens.tokenCount));
  return (
    <div className="notes-knowledge-memory-grid">
      <section aria-label="核心 L0" className="notes-knowledge-notes-section">
        <div>
          <Button
            onClick={() => {
              setOpen(true);
              void snapshot.refetch();
            }}
          >
            刷新核心上下文
          </Button>
        </div>
        {(error || (snapshot.error && open)) && <p role="alert">{error || snapshot.error?.message}</p>}
        <p role="status">{notice}</p>
        {data && (
          <>
            <p>
              用量 {tokens} / {KNOWLEDGE_LIMITS.coreTokens} tokens · {data.budget.returnedChars} 字符
            </p>
            <progress value={"estimatedTokens" in data.tokens ? data.tokens.estimatedTokens : data.tokens.tokenCount} max={KNOWLEDGE_LIMITS.coreTokens} aria-label="核心上下文 token 用量" />
            {data.omittedCount > 0 && <p>{data.omittedCount} 条在当前预算之外。</p>}
            {!data.items.length && <EmptyState title="没有可用核心记忆" />}
            <ul className="notes-knowledge-search-results">
              {data.items.map((item) => (
                <li key={item.ref}>
                  <Button variant="ghost" onClick={() => select(item.ref)}>
                    {item.title}
                  </Button>
                  {item.summary && <p>{item.summary}</p>}
                  {writable && item.contentKind === "memory" && (
                    <Button disabled={!!busy} loading={busy === item.id} onClick={() => void remove(item)}>
                      移出核心
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {selected && <KnowledgeReference key={selected} reference={selected} close={() => select(undefined)} choose={select} />}
    </div>
  );
}

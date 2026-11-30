import { decodeKnowledgeRef, type EventPayload, type KnowledgeCapabilityOutput, type KnowledgeRef } from "@huhu/contracts";
import { Button, DataTable, Dialog, EmptyState, Field, Segmented, Select, type DataTableColumn } from "@huhu/ui";
import { createPlanIntentId, useCapability, useEngine, useEngineEvents, useQueryClient, writeAutomationPlanLink } from "@huhu/workbench";
import { BookOpen } from "lucide-react";
import { lazy, Suspense, useId, useRef, useState } from "react";
import type { WikiPages } from "../shared/wiki.js";

const Article = lazy(() => import("@huhu/editor/rich").then((module) => ({ default: module.CompactMarkdownView })));
const Properties = lazy(() => import("@huhu/editor/rich").then((module) => ({ default: module.ReadonlyPropertyPanel })));
const EditorRoot = lazy(() => import("@huhu/editor/rich").then((module) => ({ default: module.OkRoot })));
type Status = KnowledgeCapabilityOutput<"wiki.status">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Page = WikiPages["pages"][number];
type Sources = KnowledgeCapabilityOutput<"knowledge.sources.list">;
type Plan = { plan: { planId: string } | null; schedulerAvailable: boolean };
const states = { pending: "等待", running: "构建中", success: "已发布", partial: "部分覆盖", "no-op": "无变化", failed: "失败", blocked: "受阻", cancelled: "已取消" } as const;
const freshness = { current: "当前", stale: "待更新", unknown: "待核对", pending: "核对中", missing: "未构建" } as const;
const category = { entity: "实体", topic: "主题", relation: "关系", metric: "指标", "open-question": "未解问题", index: "首页", schema: "页面规范", usage: "阅读指南" } as const;
const columns: DataTableColumn<Page>[] = [
  { id: "title", header: "页面", cell: (page) => page.title },
  { id: "status", header: "状态", width: 105, cell: (page) => freshness[page.freshness.state] },
  { id: "checked", header: "最近检查", width: 125, cell: (page) => page.freshness.checkedAt?.slice(0, 10) ?? "—" },
];
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function KnowledgeWiki({
  writable,
  selectedFile,
  pageId,
  select,
  project,
  setProject,
  open,
  openAutomations,
}: {
  writable: boolean;
  selectedFile: string | null;
  pageId: string | null;
  select(id: string | null): void;
  project: string;
  setProject(value: string): void;
  open(path: string): void;
  openAutomations?(): void;
}) {
  const engine = useEngine();
  const cache = useQueryClient();
  const id = useId();
  const [view, setView] = useState<"home" | "build">("home");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [rebuild, setRebuild] = useState(false);
  const cancelRebuild = useRef<HTMLButtonElement>(null);
  const selector = project.trim() ? { scope: { projectId: project.trim() } } : {};
  const status = useCapability<Status>("wiki.status", selector);
  const catalog = useCapability<WikiPages>("wiki.pages", selector);
  const plan = useCapability<Plan>("knowledge.jobs.plan", { stage: "compile" }, { enabled: writable });
  const sources = useCapability<Sources>("knowledge.sources.list", { ...selector, limit: 40 }, { enabled: writable });
  const lint = useCapability<KnowledgeCapabilityOutput<"wiki.lint">>("wiki.lint", selector, { enabled: view === "build" });
  const rows = catalog.data?.pages ?? [];
  const current = rows.find((row) => row.id === pageId);
  const latest = status.data?.latestAttempt;
  const running = latest?.state === "running" || latest?.state === "pending";
  const selectedSource = sources.data?.sources.find((source) => source.locator.kind === "vault" && source.locator.path === selectedFile);
  const available = sources.data?.sources.filter((source) => source.locator.kind === "vault" && source.permissions.wiki && source.permissions.model) ?? [];
  const selected = checked.filter((id) => available.some((source) => source.sourceId === id));
  const refresh = () =>
    cache.invalidateQueries({
      predicate: ({ queryKey: [vaultId, name] }) => vaultId === engine.vaultId && typeof name === "string" && (name.startsWith("wiki.") || name === "knowledge.read" || name === "knowledge.sources.list"),
    });
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "vault.fileChanged" || event.type === "vault.dirChanged" || (event.type === "entity.changed" && (event.payload as EventPayload<"entity.changed">).kind === "wiki-build"))
      void refresh();
  });

  async function act(action: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(success);
      await refresh();
    } catch (failure) {
      setError(message(failure));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const enqueue = (mode: "incremental" | "rebuild") => {
    setView("build");
    return act(() => engine.call("wiki.compile", { ...selector, ...(selected.length && { sourceIds: selected }), mode }, { write: true, intentKey: createPlanIntentId() }), "已安排 Wiki 构建。");
  };

  return (
    <section className="notes-knowledge-memory wiki-workspace" aria-label="Wiki">
      <div className="notes-knowledge-memory-bar">
        <Segmented
          label="Wiki 视图"
          value={view}
          options={[
            { value: "home", label: "Wiki 首页" },
            { value: "build", label: "构建状态" },
          ]}
          onChange={(value) => {
            select(null);
            setView(value);
          }}
        />
        {writable && (
          <div className="notes-knowledge-memory-actions">
            <Button loading={busy && !rebuild} disabled={running} onClick={() => void enqueue("incremental")}>
              {latest?.work && (latest.work.backlog || latest.work.pendingTopics) ? "继续构建" : "立即更新"}
            </Button>
            {view === "build" && (
              <Button disabled={running || busy} onClick={() => setRebuild(true)}>
                完整重建…
              </Button>
            )}
          </div>
        )}
        {rebuild && (
          <Dialog
            open
            title="完整重建 Wiki"
            initialFocusRef={cancelRebuild}
            onClose={() => {
              if (!busy) setRebuild(false);
            }}
            actions={
              <>
                <Button ref={cancelRebuild} disabled={busy} onClick={() => setRebuild(false)}>
                  取消
                </Button>
                <Button
                  variant="primary"
                  loading={busy}
                  onClick={() => {
                    setRebuild(false);
                    void enqueue("rebuild");
                  }}
                >
                  开始重建
                </Button>
              </>
            }
          >
            <p>从当前获准的来源逐批重建。核对完成后切换发布，人工段落会保留。</p>
          </Dialog>
        )}
      </div>
      <div className="notes-wiki-content">
        {error && (
          <p role="alert" className="hu-field-error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {(status.error || catalog.error) && (
          <p role="alert" className="hu-field-error">
            {message(status.error ?? catalog.error)}
          </p>
        )}
        <Field label="项目范围" htmlFor={id}>
          <input
            className="hu-input"
            id={id}
            value={project}
            onChange={(event) => {
              setProject(event.target.value);
              setChecked([]);
              select(null);
            }}
            placeholder="Vault"
          />
        </Field>
        {view === "build" ? (
          <>
            <h2>构建状态</h2>
            <dl className="notes-wiki-summary">
              <dt>最后成功构建</dt>
              <dd>{status.data?.lastSuccessful?.freshness.checkedAt ?? "尚未发布"}</dd>
              <dt>最近尝试</dt>
              <dd role="status">{latest ? states[latest.state] : "等待首次构建"}</dd>
            </dl>
            {latest && (
              <>
                {running && <progress aria-label="构建来源处理进度" max={latest.manifest.expected || 1} value={latest.manifest.expected ? latest.manifest.processed + latest.manifest.failed + latest.manifest.skipped : undefined} />}
                <dl className="notes-wiki-summary">
                  <dt>期望来源</dt>
                  <dd>{latest.manifest.expected}</dd>
                  <dt>已处理</dt>
                  <dd>{latest.manifest.processed}</dd>
                  <dt>失败</dt>
                  <dd>{latest.manifest.failed}</dd>
                  <dt>跳过</dt>
                  <dd>{latest.manifest.skipped}</dd>
                  {latest.work && (
                    <>
                      <dt>本批提取</dt>
                      <dd>{latest.work.extracted}</dd>
                      <dt>复用</dt>
                      <dd>{latest.work.reused}</dd>
                      <dt>待处理</dt>
                      <dd>{latest.work.backlog}</dd>
                      <dt>待核主题批次</dt>
                      <dd>{latest.work.pendingTopics}</dd>
                      <dt>重核主题</dt>
                      <dd>{latest.work.reviewedTopics}</dd>
                    </>
                  )}
                </dl>
                {latest.coverage.state !== "complete" && (
                  <ul>
                    {latest.coverage.gaps.map(({ ref, reason }, index) => (
                      <li key={String(ref) + index}>{reason}</li>
                    ))}
                  </ul>
                )}
                {running && writable && (
                  <Button disabled={busy} onClick={() => void act(() => engine.call("knowledge.jobs.cancel", { jobId: latest.occurrenceId.replace(/^periodic-/, "job-") }, { write: true }), "已请求取消。")}>
                    取消构建
                  </Button>
                )}
              </>
            )}
            <h3>结构与来源检查</h3>
            {lint.error && <p role="alert">{message(lint.error)}</p>}
            {lint.data?.diagnostics.length ? (
              <ul>
                {lint.data.diagnostics.map((finding, index) => {
                  const page = finding.ref && rows.find(({ id }) => id === decodeKnowledgeRef(finding.ref!).id);
                  return (
                    <li key={finding.code + index}>
                      {finding.message}
                      {page && (
                        <Button
                          onClick={() => {
                            select(page.id);
                            setView("home");
                          }}
                        >
                          {page.title}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              lint.data && <p>{lint.data.coverage.state === "unknown" ? "还没有可检查的发布。" : "已检查页面结构和证据锚点。事实准确性由来源复核。"}</p>
            )}
            {plan.data?.plan && openAutomations && (
              <Button
                onClick={() => {
                  writeAutomationPlanLink(engine.vaultId, plan.data!.plan!.planId);
                  openAutomations();
                }}
              >
                在自动化中心查看
              </Button>
            )}
          </>
        ) : current ? (
          <WikiArticle key={current.id} page={current} pages={rows} open={open} select={select} writable={writable} />
        ) : (
          <>
            <h2>Wiki 首页</h2>
            <p>按主题浏览，核对结论时打开所引用的来源修订。</p>
            {status.data?.lastSuccessful && (
              <p>
                最后成功构建 {status.data.lastSuccessful.freshness.checkedAt?.slice(0, 10)} · {freshness[status.data.lastSuccessful.freshness.state]}
              </p>
            )}
            {writable && (
              <details>
                <summary>选择编译来源</summary>
                {selectedFile && /\.(md|txt)$/i.test(selectedFile) && (!selectedSource?.permissions.wiki || !selectedSource?.permissions.model) && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void act(
                        () =>
                          engine.call(
                            "knowledge.sources.configure",
                            {
                              ...selector,
                              ...(selectedSource ? { sourceId: selectedSource.sourceId, expectedRevision: selectedSource.configurationRevision } : { registration: { kind: "vault", path: selectedFile }, expectedRevision: "r0" }),
                              permissions: { ...selectedSource?.permissions, wiki: true, model: true, evidence: true },
                              retain: selectedSource?.retain ?? false,
                            },
                            { write: true, intentKey: createPlanIntentId() },
                          ),
                        "已允许当前笔记参与 Wiki 编译。",
                      )
                    }
                  >
                    允许当前笔记用于 Wiki、模型和引用
                  </Button>
                )}
                {available.length > 0 && (
                  <fieldset>
                    <legend>构建范围</legend>
                    <p>未选择时沿用集合现有范围。</p>
                    {available.map((source) => (
                      <label key={source.sourceId} className="notes-wiki-source-option">
                        <input type="checkbox" checked={checked.includes(source.sourceId)} onChange={(event) => setChecked(event.target.checked ? [...checked, source.sourceId] : checked.filter((value) => value !== source.sourceId))} />
                        {source.locator.kind === "vault" && source.locator.path}
                      </label>
                    ))}
                  </fieldset>
                )}
              </details>
            )}
            {!rows.length && !catalog.isLoading ? (
              <EmptyState icon={BookOpen} title="尚未发布 Wiki" />
            ) : (
              Object.entries(category).map(([key, label]) => {
                const group = rows.filter((row) => row.category === key);
                return group.length ? (
                  <section key={key}>
                    <h3>{label}</h3>
                    <DataTable label={label} rows={group} columns={columns} rowKey={(row) => row.id} onOpen={(row) => select(row.id)} onSelect={(row) => select(row.id)} />
                  </section>
                ) : null;
              })
            )}
          </>
        )}
      </div>
    </section>
  );
}

function WikiArticle({ page, pages, writable, select, open }: { page: Page; pages: Page[]; writable: boolean; select(id: string | null): void; open(path: string): void }) {
  const [ref, setRef] = useState<KnowledgeRef | undefined>();
  const engine = useEngine();
  const cache = useQueryClient();
  const fieldId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const [compare, setCompare] = useState(false);
  const [selectedRevision, setRevision] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const versions = useCapability<KnowledgeCapabilityOutput<"wiki.history">>("wiki.history", { pageId: page.id }, { enabled: compare });
  const older = versions.data?.find(({ revision, current }) => !current && revision === selectedRevision) ?? versions.data?.find(({ current }) => !current);
  const restorable = writable && older && ["entity", "topic", "relation", "metric"].includes(page.category);
  async function restore() {
    if (!older || busy) return;
    setBusy(true);
    setError(null);
    try {
      await engine.call("wiki.restore", { ref: older.ref, expectedRevision: page.revision }, { write: true, intentKey: createPlanIntentId() });
      setConfirm(false);
      setRevision("");
      await cache.invalidateQueries({ predicate: ({ queryKey: [vaultId, name] }) => vaultId === engine.vaultId && typeof name === "string" && (name.startsWith("wiki.") || name === "knowledge.read") });
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }
  const document = useCapability<Read>("knowledge.read", { ref: page.ref, freshness: "allow_stale" });
  const diff = useCapability<KnowledgeCapabilityOutput<"wiki.diff">>("wiki.diff", { pageId: page.id, fromRevision: older?.revision ?? page.previousRevision ?? page.revision, toRevision: page.revision }, { enabled: compare });
  return (
    <div className="notes-wiki-page-layout">
      <article>
        <Button onClick={() => select(null)}>返回 Wiki 首页</Button>
        <h2>{page.title}</h2>
        <p className="notes-wiki-path">
          {page.path} · {page.revision}
        </p>
        {page.checkedReason && <p>{page.checkedReason}</p>}
        {page.freshness.state !== "current" && <p role="status">此页需要核对最新来源。请按准确修订核对引用。</p>}
        {page.override && <p role="status">生成区有人工改动，可查看三方差异。</p>}
        <div className="notes-knowledge-memory-actions">
          {writable && page.category !== "schema" && page.category !== "usage" && <Button onClick={() => open(page.path)}>打开笔记编辑</Button>}
          {(page.previousRevision || page.override) && <Button onClick={() => setCompare(!compare)}>{compare ? "关闭版本比较" : "版本比较"}</Button>}
        </div>
        {compare && (
          <section aria-label="Wiki 版本">
            {versions.error && <p role="alert">{message(versions.error)}</p>}
            {older && (
              <Field label="历史修订" htmlFor={fieldId}>
                <Select id={fieldId} value={older.revision} onChange={(event) => setRevision(event.target.value)}>
                  {versions.data
                    ?.filter(({ current }) => !current)
                    .map(({ revision, at, reason }) => (
                      <option key={revision} value={revision}>
                        {at} · {reason}
                      </option>
                    ))}
                </Select>
              </Field>
            )}
            {restorable && (
              <Button
                onClick={() => {
                  setError(null);
                  setConfirm(true);
                }}
              >
                恢复此修订…
              </Button>
            )}
          </section>
        )}
        {confirm && older && (
          <Dialog
            open
            title="恢复 Wiki 修订"
            initialFocusRef={cancel}
            error={error}
            onClose={() => {
              if (!busy) setConfirm(false);
            }}
            actions={
              <>
                <Button ref={cancel} disabled={busy} onClick={() => setConfirm(false)}>
                  取消
                </Button>
                <Button variant="primary" loading={busy} onClick={() => void restore()}>
                  发布恢复版本
                </Button>
              </>
            }
          >
            <p>将核对 {older.revision} 的来源和当前许可。通过后发布新生成区，保留当前人工段落。</p>
          </Dialog>
        )}
        {diff.data && compare && <pre className="notes-knowledge-memory-text">{diff.data.diff}</pre>}
        {diff.error && compare && <p role="alert">{message(diff.error)}</p>}
        {document.error && <p role="alert">{message(document.error)}</p>}
        {document.data?.content && (
          <Suspense fallback={<p role="status">正在读取页面…</p>}>
            <Article
              id={page.ref}
              value={document.data.content}
              pages={pages}
              onOpenPath={(path) => {
                const target = pages.find((item) => item.path === path);
                if (target) select(target.id);
              }}
            />
          </Suspense>
        )}
        {document.data?.truncated && <p role="status">预览已达到读取预算。打开笔记可查看全文。</p>}
        {page.sourceRefs.length > 0 && (
          <details open>
            <summary>来源与修订</summary>
            <ul>
              {page.sourceRefs.map((reference, index) => (
                <li key={reference}>
                  <Button onClick={() => setRef(reference)}>
                    打开来源 {index + 1} · {decodeKnowledgeRef(reference).revision.slice(0, 14)}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </article>
      {ref && <SourcePanel reference={ref} close={() => setRef(undefined)} />}
    </div>
  );
}

function SourcePanel({ reference, close }: { reference: KnowledgeRef; close(): void }) {
  const result = useCapability<Read>("knowledge.read", { ref: reference, freshness: "allow_stale" });
  const properties = result.data?.sourceProperties;
  return (
    <aside className="notes-knowledge-memory-detail" aria-label="引用来源">
      <header>
        <h3>{result.data?.title ?? "引用来源"}</h3>
        <Button onClick={close}>关闭来源</Button>
      </header>
      <p className="notes-wiki-path">引用修订 {decodeKnowledgeRef(reference).revision}</p>
      {result.error && <p role="alert">{message(result.error)}</p>}
      {properties && (
        <Suspense fallback={null}>
          <EditorRoot className="ok-root">
            <Properties text={properties.text} heading="属性" managedKeys={properties.managedKeys} managedHint="知识系统受管属性" />
          </EditorRoot>
        </Suspense>
      )}
      {result.data?.freshness.state === "stale" && <p>引用来自旧修订。</p>}
      {result.data?.content && <blockquote className="notes-knowledge-memory-text">{result.data.content}</blockquote>}
    </aside>
  );
}

import "./knowledge-surfaces.css";
import { ContentButton } from "@huhu/ui/controls";
import {
  decodeKnowledgeRef,
  type EventPayload,
  type KnowledgeCapabilityOutput,
  type KnowledgeRef,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  DialogPresence,
  type DialogPresentation,
  Badge,
  Banner,
  Button,
  Dialog,
  EmptyState,
  Field,
  Select,
} from "@huhu/ui";
import { DataTable, type DataTableColumn } from "@huhu/ui/data-table";
import {
  useWorkbenchTimeZone,
  createPlanIntentId,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  writeAutomationPlanLink,
} from "@huhu/workbench";
import { BookOpen, Home, Layers, RefreshCw, Settings2 } from "lucide-react";
import { lazy, Suspense, useId, useLayoutEffect, useRef, useState } from "react";
import { ModelSettings } from "./KnowledgeJobs.js";
import { generatedBlocks, wikiBuildStageNames, type WikiActivity, type WikiPages } from "../shared/wiki.js";

const Article = lazy(() => import("@huhu/editor/rich").then((module) => ({ default: module.CompactMarkdownView })));
const Properties = lazy(() =>
  import("@huhu/editor/rich").then((module) => ({ default: module.ReadonlyPropertyPanel })),
);
const EditorRoot = lazy(() => import("@huhu/editor/rich").then((module) => ({ default: module.OkRoot })));
type Status = KnowledgeCapabilityOutput<"wiki.status">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Page = WikiPages["pages"][number];
type Sources = KnowledgeCapabilityOutput<"knowledge.sources.list">;
type Plan = { plan: { planId: string } | null; schedulerAvailable: boolean };
const states = {
  pending: "等待",
  running: "构建中",
  success: "已发布",
  partial: "部分覆盖",
  "no-op": "无变化",
  failed: "失败",
  blocked: "受阻",
  cancelled: "已取消",
} as const;
const freshness = {
  current: "当前",
  stale: "待更新",
  unknown: "待核对",
  pending: "核对中",
  missing: "未构建",
} as const;
const category = {
  entity: "实体",
  topic: "主题",
  relation: "关系",
  metric: "指标",
  "open-question": "未解问题",
  index: "首页",
  schema: "页面规范",
  usage: "阅读指南",
} as const;
const groups = ["entity", "topic", "relation", "metric", "open-question"] as const;
const buildColumns = (zone: string | null): DataTableColumn<BuildRow>[] => [
  { id: "at", header: "时间", cell: (build) => formatVaultInstant(build.at, zone) },
  {
    id: "state",
    header: "状态",
    width: 105,
    cell: (row) => (row.build ? <BuildBadge build={row.build} /> : <Badge>{row.state}</Badge>),
  },
];
type Build = NonNullable<Status["latestAttempt"]>;
type Job = KnowledgeCapabilityOutput<"knowledge.jobs.list">["jobs"][number];
type BuildRow = { id: string; at: string | null; state: string; build?: Build };
const jobStates: Record<Job["state"], string> = {
  pending: "等待",
  running: "构建中",
  committed: "已发布",
  "no-op": "已完成",
  retry: "待重试",
  "dead-letter": "失败",
  blocked: "受阻",
  cancelled: "已取消",
};

function BuildBadge({ build }: { build: Build }) {
  return (
    <Badge
      tone={
        build.state === "success" || build.state === "no-op"
          ? "success"
          : build.state === "failed"
            ? "danger"
            : build.state === "running"
              ? "blue"
              : "warning"
      }
    >
      {states[build.state]}
    </Badge>
  );
}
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
  open(path: string, locate?: string): void;
  openAutomations?(): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const cache = useQueryClient();
  const id = useId();
  const [view, setView] = useState<"home" | "build">("home");
  const [preview, setPreview] = useState(false);
  const [previewPage, setPreviewPage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [queued, setQueued] = useState<string>();
  const [rebuild, setRebuild] = useState(false);
  const [modelSettings, setModelSettings] = useState(false);
  const cancelRebuild = useRef<HTMLButtonElement>(null);
  const selector = project.trim() ? { scope: { projectId: project.trim() } } : {};
  const status = useCapability<Status>("wiki.status", selector);
  const catalog = useCapability<WikiPages>("wiki.pages", selector);
  const plan = useCapability<Plan>("knowledge.jobs.plan", { stage: "compile" }, { enabled: writable });
  const sources = useCapability<Sources>(
    "knowledge.sources.list",
    { ...selector, limit: 20 },
    { enabled: writable && preview },
  );
  const fileSource = useCapability<Sources>(
    "knowledge.sources.list",
    { ...selector, path: selectedFile, limit: 1 },
    { enabled: writable && preview && !!selectedFile },
  );
  const queuedJob = useCapability<Job>("knowledge.jobs.read", { jobId: queued }, { enabled: !!queued });
  const lint = useCapability<KnowledgeCapabilityOutput<"wiki.lint">>("wiki.lint", selector, {
    enabled: view === "build",
  });
  const activity = useCapability<WikiActivity>("wiki.activity", selector, { enabled: writable && view === "build" });
  const jobs = useCapability<KnowledgeCapabilityOutput<"knowledge.jobs.list">>(
    "knowledge.jobs.list",
    { stage: "compile", ...selector, limit: 10 },
    { enabled: writable && view === "build" },
  );
  const rows = catalog.error ? [] : (catalog.data?.pages ?? []);
  const pages = rows.filter((row) => groups.some((kind) => kind === row.category));
  const current = rows.find((row) => row.id === pageId);
  const latest = status.error ? undefined : status.data?.latestAttempt;
  const successful = status.error ? undefined : status.data?.lastSuccessful;
  const inQueue =
    !!queued &&
    !queuedJob.error &&
    (!queuedJob.data || queuedJob.data.state === "pending" || queuedJob.data.state === "running");
  const running = inQueue || latest?.state === "running" || latest?.state === "pending";
  const cancelId = inQueue ? queued : running ? latest?.occurrenceId.replace(/^periodic-/, "job-") : undefined;
  const model = useCapability<{ configured: boolean }>("knowledge.model.read", {}, { enabled: writable });
  const blocked = model.data?.configured === false;
  const lastCoverage = latest?.coverage.state === "partial" ? latest : successful;
  const pending = pages.filter((page) => page.freshness.state !== "current").length;
  const conflicts = pages.reduce((count, page) => count + page.conflictCount, 0);
  const gaps = pages.reduce((count, page) => count + page.gapCount, 0);
  const coverage =
    lastCoverage?.coverage.state === "partial"
      ? `部分覆盖 · ${lastCoverage.manifest.failed} 失败 ${lastCoverage.manifest.skipped} 跳过`
      : lastCoverage?.coverage.state === "complete"
        ? "覆盖完整"
        : "未核对";
  const focusPage = (id: string | null) => {
    setView("home");
    select(id);
  };
  const comparePage = rows.find((page) => page.id === previewPage && page.override);
  const measured =
    latest && !activity.error && latest.occurrenceId === activity.data?.occurrenceId ? activity.data : undefined;
  const buildRows: BuildRow[] = [];
  for (const build of [latest, successful]) {
    if (build && !buildRows.some(({ id }) => id === build.occurrenceId))
      buildRows.push({ id: build.occurrenceId, at: build.freshness.checkedAt, state: states[build.state], build });
  }
  if (!jobs.error)
    for (const job of jobs.data?.jobs ?? []) {
      const id = job.occurrenceId ?? job.jobId;
      if (!buildRows.some((row) => row.id === id))
        buildRows.push({ id, at: job.updatedAt, state: jobStates[job.state] });
    }
  buildRows.sort((left, right) => (right.at ?? "").localeCompare(left.at ?? ""));
  const selectedSource = fileSource.error ? undefined : fileSource.data?.sources[0];
  const available = sources.error
    ? []
    : (sources.data?.sources.filter(
        (source) => source.locator.kind === "vault" && source.permissions.wiki && source.permissions.model,
      ) ?? []);
  const selected = sources.error ? [] : checked;
  const refresh = () =>
    cache.invalidateQueries({
      predicate: ({ queryKey: [vaultId, name] }) =>
        vaultId === engine.vaultId &&
        typeof name === "string" &&
        (name.startsWith("wiki.") || name === "knowledge.read" || name === "knowledge.sources.list"),
    });
  useEngineEvents((event) => {
    if (event.type === "entity.changed") {
      const { kind } = event.payload as EventPayload<"entity.changed">;
      if (kind === "wiki-activity") void cache.invalidateQueries({ queryKey: [engine.vaultId, "wiki.activity"] });
      if (kind === "periodic-occurrence") {
        void cache.invalidateQueries({ queryKey: [engine.vaultId, "knowledge.jobs.list"] });
        void cache.invalidateQueries({ queryKey: [engine.vaultId, "knowledge.jobs.read"] });
      }
    }
    if (
      event.type === "knowledge.policyChanged" ||
      event.type === "vault.fileChanged" ||
      event.type === "vault.dirChanged" ||
      (event.type === "entity.changed" && (event.payload as EventPayload<"entity.changed">).kind === "wiki-build")
    )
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
    return act(async () => {
      const receipt = await engine.call<KnowledgeCapabilityOutput<"wiki.compile">>(
        "wiki.compile",
        { ...selector, ...(selected.length && { sourceIds: selected }), mode },
        { write: true, intentKey: createPlanIntentId() },
      );
      setQueued(receipt.runId);
    }, "已安排 Wiki 构建。");
  };

  return (
    <section className="notes-kn-wiki" role="tabpanel" aria-label="Wiki">
      <div className="notes-kn-toolbar notes-kn-wiki-summary">
        <strong>Wiki</strong>
        <span className="notes-kn-meta">{pages.length} 页</span>
        {lastCoverage?.coverage.state === "partial" ? (
          <Badge tone="warning">{coverage}</Badge>
        ) : pages.length > 0 && !pending && latest?.coverage.state === "complete" ? (
          <Badge tone="success">全部最新</Badge>
        ) : (
          pending > 0 && <Badge tone="warning">{pending} 待更新</Badge>
        )}
        {conflicts > 0 && <Badge tone="danger">{conflicts} 冲突</Badge>}
        {gaps > 0 && <Badge>{gaps} 缺口</Badge>}
        {successful && (
          <span className="notes-kn-meta">最后成功构建 {formatVaultInstant(successful.freshness.checkedAt, zone)}</span>
        )}
        {latest && (
          <span className="notes-kn-meta">
            最近尝试 <BuildBadge build={latest} /> {formatVaultInstant(latest.freshness.checkedAt, zone)}
          </span>
        )}
        <div className="notes-kn-toolbar-end">
          <Button
            icon={Layers}
            onClick={() => {
              setPreviewPage(current?.id ?? rows.find(({ override }) => override)?.id);
              setPreview(true);
            }}
          >
            更新预览…
          </Button>
          {writable && (
            <Button
              variant="primary"
              icon={RefreshCw}
              loading={busy && !rebuild}
              disabled={running}
              onClick={() => void enqueue("incremental")}
            >
              {latest?.work && (latest.work.backlog || latest.work.pendingTopics) ? "继续构建" : "立即更新"}
            </Button>
          )}
        </div>
      </div>
      <div className="notes-kn-wiki-layout">
        <nav className="notes-kn-wiki-nav" aria-label="Wiki 目录">
          <ContentButton
            variant="navigation"
            aria-current={view === "home" && !current ? "page" : undefined}
            onClick={() => focusPage(null)}
          >
            <Home size={14} aria-hidden /> 总览
          </ContentButton>
          <ContentButton
            variant="navigation"
            aria-current={view === "build" ? "page" : undefined}
            onClick={() => {
              select(null);
              setView("build");
            }}
          >
            <RefreshCw size={14} aria-hidden /> 构建状态
          </ContentButton>
          {groups.map((kind) => {
            const group = pages.filter(({ category: value }) => value === kind);
            if (!group.length) return null;
            return (
              <section key={kind}>
                <h3>
                  {category[kind]} · {group.length}
                </h3>
                {group.map((page) => (
                  <ContentButton
                    key={page.id}
                    variant="navigation"
                    aria-current={current?.id === page.id ? "page" : undefined}
                    onClick={() => focusPage(page.id)}
                  >
                    {page.title}
                  </ContentButton>
                ))}
              </section>
            );
          })}
        </nav>
        <div className="notes-wiki-content">
          {error && <Banner tone="danger">{error}</Banner>}
          {notice && <Banner tone="blue">{notice}</Banner>}
          {(status.error || catalog.error) && <Banner tone="danger">{message(status.error ?? catalog.error)}</Banner>}
          {view === "build" ? (
            <>
              <header className="notes-kn-stack">
                <div className="notes-knowledge-memory-actions">
                  <Badge tone="violet">知识整理</Badge>
                  <Badge>{project.trim() || "当前资料库"}</Badge>
                </div>
                <h2>构建状态</h2>
              </header>
              <WikiBuildTimes successful={successful} latest={latest} />
              {latest ? (
                <section className="notes-kn-card">
                  <div className="notes-knowledge-memory-actions">
                    <BuildBadge build={latest} />
                  </div>
                  {latest.coverage.state !== "complete" && (
                    <Banner>
                      {latest.reason === "MODEL_UNAVAILABLE"
                        ? "尚未配置知识模型"
                        : `本次构建${states[latest.state]}。最后成功构建 ${successful ? formatVaultInstant(successful.freshness.checkedAt, zone) : "尚未发布"}。`}
                    </Banner>
                  )}
                  <WikiStages build={latest} activity={measured} />
                  <dl className="notes-kn-metrics">
                    {[
                      ["期望来源", latest.manifest.expected],
                      ["已处理", latest.manifest.processed],
                      ["失败", latest.manifest.failed],
                      ["跳过", latest.manifest.skipped],
                    ].map(([label, count]) => (
                      <div key={label} className="notes-kn-card">
                        <dt>{label}</dt>
                        <dd>{count}</dd>
                      </div>
                    ))}
                  </dl>
                  {latest.work && (
                    <p className="notes-kn-meta">
                      本批提取 {latest.work.extracted} · 复用 {latest.work.reused} · 待处理 {latest.work.backlog} ·
                      待核主题批次 {latest.work.pendingTopics} · 重核主题 {latest.work.reviewedTopics}
                    </p>
                  )}
                  {latest.coverage.state !== "complete" && latest.coverage.gaps.length > 0 && (
                    <section className="notes-kn-stack">
                      <h3>缺失范围</h3>
                      <ul>
                        {latest.coverage.gaps.map(({ ref, reason }, index) => (
                          <li key={String(ref) + index}>{reason}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </section>
              ) : (
                <div className="notes-kn-card">
                  <EmptyState icon={BookOpen} title={blocked ? "尚未配置知识模型" : "等待首次构建"} />
                </div>
              )}
              <div className="notes-knowledge-memory-actions">
                {cancelId && writable && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void act(
                        () => engine.call("knowledge.jobs.cancel", { jobId: cancelId }, { write: true }),
                        "已请求取消。",
                      )
                    }
                  >
                    取消构建
                  </Button>
                )}
                {latest && ["failed", "blocked", "cancelled", "partial"].includes(latest.state) && writable && (
                  <Button disabled={busy} onClick={() => void enqueue("incremental")}>
                    重试构建
                  </Button>
                )}
                {writable && (
                  <Button disabled={running || busy} onClick={() => setRebuild(true)}>
                    完整重建…
                  </Button>
                )}
                {plan.data?.plan && openAutomations && (
                  <Button
                    onClick={() => {
                      writeAutomationPlanLink(engine.vaultId, plan.data!.plan!.planId);
                      openAutomations();
                    }}
                  >
                    在自动化中心查看运行和费用
                  </Button>
                )}
              </div>
              {buildRows.length > 0 && (
                <section className="notes-kn-card">
                  <h3>构建记录</h3>
                  <DataTable
                    label="Wiki 构建记录"
                    density="compact"
                    columns={buildColumns(zone)}
                    rows={buildRows}
                    rowKey={({ id }) => id}
                  />
                </section>
              )}
              <section className="notes-kn-card">
                <h3>结构与来源检查</h3>
                {lint.error && <Banner tone="danger">{message(lint.error)}</Banner>}
                {lint.data?.diagnostics.length ? (
                  <ul>
                    {lint.data.diagnostics.map((finding, index) => {
                      const page = finding.ref && rows.find(({ id }) => id === decodeKnowledgeRef(finding.ref!).id);
                      return (
                        <li key={finding.code + index}>
                          {finding.message}{" "}
                          {page && (
                            <Button variant="ghost" onClick={() => focusPage(page.id)}>
                              {page.title}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  lint.data && (
                    <p>
                      {lint.data.coverage.state === "unknown" ? "还没有可检查的发布。" : "已检查页面结构和证据锚点。"}
                    </p>
                  )
                )}
              </section>
            </>
          ) : current ? (
            <WikiArticle
              key={current.ref}
              page={current}
              pages={rows}
              open={open}
              select={focusPage}
              writable={writable}
            />
          ) : !rows.length && !catalog.isLoading && !catalog.error ? (
            <div className="notes-kn-wiki-empty" data-testid="wiki-empty">
              <EmptyState
                icon={BookOpen}
                title={blocked ? "尚未配置知识模型" : latest?.state === "failed" ? "首次构建失败" : "尚未发布 Wiki"}
                hint={
                  blocked
                    ? "生成 Wiki 需要先配置知识模型。原件不会被修改。"
                    : "原件都在，只是还没有编译 Wiki 页面。生成不会修改任何原文件。"
                }
                action={
                  writable ? (
                    blocked ? (
                      <Button variant="primary" icon={Settings2} onClick={() => setModelSettings(true)}>
                        配置知识模型
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        icon={RefreshCw}
                        loading={busy && !rebuild}
                        disabled={running}
                        onClick={() => void enqueue("incremental")}
                      >
                        立即生成
                      </Button>
                    )
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <header className="notes-kn-stack">
                <div className="notes-knowledge-memory-actions">
                  <Badge>受管 · 只读</Badge>
                </div>
                <h2>Wiki 首页</h2>
                <p className="notes-kn-meta">按主题浏览，用结论所引的原文修订核对细节。</p>
              </header>
              <dl className="notes-kn-metrics">
                {[
                  ["页面", pages.length],
                  ["待更新", pending],
                  ["冲突", conflicts],
                  ["知识缺口", gaps],
                  ["输入覆盖", coverage],
                ].map(([label, value]) => (
                  <div className="notes-kn-card" key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {pages.length > 0 && (
                <section className="notes-kn-card">
                  <h3>从哪里开始</h3>
                  <div className="notes-knowledge-memory-actions">
                    {pages
                      .filter((page) => page.category !== "open-question")
                      .slice(0, 4)
                      .map((page) => (
                        <Button variant="ghost" key={page.id} onClick={() => focusPage(page.id)}>
                          {page.title}
                        </Button>
                      ))}
                    {rows
                      .filter((page) => page.category === "usage" || page.category === "schema")
                      .map((page) => (
                        <Button variant="ghost" key={page.id} onClick={() => focusPage(page.id)}>
                          {page.title}
                        </Button>
                      ))}
                  </div>
                </section>
              )}
              <section className="notes-kn-card">
                <h3>最近更新</h3>
                <WikiBuildTimes successful={successful} latest={latest} />
              </section>
            </>
          )}
        </div>
      </div>
      <DialogPresence>
        {(presentation) =>
          modelSettings && <ModelSettings presentation={presentation} close={() => setModelSettings(false)} />
        }
      </DialogPresence>
      <Dialog
        compact
        open={rebuild}
        title="完整重建 Wiki"
        initialFocusRef={cancelRebuild}
        onClose={() => setRebuild(false)}
        actions={
          <>
            <Button ref={cancelRebuild} onClick={() => setRebuild(false)}>
              取消
            </Button>
            <Button
              variant="primary"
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
      <Dialog
        compact
        open={preview}
        wide
        title="Wiki 更新预览"
        error={error || undefined}
        onClose={() => setPreview(false)}
        actions={
          <>
            <Button onClick={() => setPreview(false)}>关闭</Button>
            {writable && (
              <Button
                variant="primary"
                disabled={running || busy}
                onClick={() => {
                  setPreview(false);
                  void enqueue("incremental");
                }}
              >
                立即更新
              </Button>
            )}
          </>
        }
      >
        <div className="notes-kn-stack">
          <Field label="项目范围" htmlFor={id}>
            <input
              className="hu-input"
              id={id}
              value={project}
              onChange={(event) => {
                setProject(event.target.value);
                setChecked([]);
                select(null);
                setPreviewPage(undefined);
              }}
              placeholder="当前资料库"
            />
          </Field>
          {writable &&
            !fileSource.isLoading &&
            !fileSource.error &&
            selectedFile &&
            /\.(md|txt)$/i.test(selectedFile) &&
            (!selectedSource?.permissions.wiki || !selectedSource?.permissions.model) && (
              <Button
                disabled={busy}
                onClick={() =>
                  void act(
                    () =>
                      engine.call(
                        "knowledge.sources.configure",
                        {
                          ...selector,
                          ...(selectedSource
                            ? {
                                sourceId: selectedSource.sourceId,
                                expectedRevision: selectedSource.configurationRevision,
                              }
                            : { registration: { kind: "vault", path: selectedFile }, expectedRevision: "r0" }),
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
          {writable && (
            <fieldset className="notes-kn-card">
              <legend>构建范围</legend>
              {sources.error && <Banner tone="danger">{message(sources.error)}</Banner>}
              <p className="notes-kn-meta">未选择时沿用集合现有范围。</p>
              {available.map((source) => (
                <label key={source.sourceId} className="notes-kn-switch-row">
                  <input
                    type="checkbox"
                    checked={checked.includes(source.sourceId)}
                    onChange={(event) =>
                      setChecked(
                        event.target.checked
                          ? [...checked, source.sourceId]
                          : checked.filter((value) => value !== source.sourceId),
                      )
                    }
                  />
                  {source.locator.kind === "vault" && source.locator.path}
                </label>
              ))}
              {!available.length && !sources.isLoading && <p>没有已授权的编译来源。</p>}
            </fieldset>
          )}
          {rows.some(({ override }) => override) && (
            <Field label="人工覆盖冲突" htmlFor={id + "-override"}>
              <Select
                id={id + "-override"}
                value={comparePage?.id ?? ""}
                onChange={(event) => setPreviewPage(event.target.value)}
              >
                <option value="">选择页面</option>
                {rows
                  .filter(({ override }) => override)
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
          {comparePage && <WikiOverride page={comparePage} />}
        </div>
      </Dialog>
    </section>
  );
}

function WikiBuildTimes({
  successful,
  latest,
}: {
  successful?: Build | null | undefined;
  latest?: Build | null | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  return (
    <div className="notes-kn-two-columns">
      <div className="notes-kn-card">
        <span className="notes-kn-meta">最后成功构建</span>
        <strong>{successful ? formatVaultInstant(successful.freshness.checkedAt, zone) : "尚未发布"}</strong>
      </div>
      <div className="notes-kn-card">
        <span className="notes-kn-meta">最近尝试</span>
        <div className="notes-knowledge-memory-actions">
          {latest ? (
            <>
              <BuildBadge build={latest} />
              <strong>{formatVaultInstant(latest.freshness.checkedAt, zone)}</strong>
            </>
          ) : (
            "等待首次构建"
          )}
        </div>
      </div>
    </div>
  );
}

function WikiStages({ build, activity }: { build: Build; activity?: WikiActivity | undefined }) {
  const stages = Object.entries(wikiBuildStageNames);
  const current = stages.findIndex(([key]) => key === activity?.stage);
  return (
    <div className="notes-kn-stack">
      <ol className="notes-kn-stages" aria-label="构建阶段">
        {stages.map(([key, stage], index) => (
          <li
            key={key}
            data-done={build.state === "success" || (current >= 0 && index < current) || undefined}
            aria-current={current === index && build.state === "running" ? "step" : undefined}
          >
            <span>{stage}</span>
            {build.state === "success" || (current >= 0 && index < current) ? (
              <span className="notes-kn-stage-state">完成</span>
            ) : (
              current === index &&
              build.state !== "no-op" && (
                <Badge tone={build.state === "running" ? "blue" : "warning"}>{states[build.state]}</Badge>
              )
            )}
          </li>
        ))}
      </ol>
      {build.state === "running" && (
        <progress
          aria-label="构建来源处理进度"
          max={build.manifest.expected || 1}
          value={
            build.manifest.expected
              ? build.manifest.processed + build.manifest.failed + build.manifest.skipped
              : undefined
          }
        />
      )}
    </div>
  );
}

function WikiOverride({ page }: { page: Page }) {
  const result = useCapability<KnowledgeCapabilityOutput<"wiki.diff">>("wiki.diff", {
    pageId: page.id,
    fromRevision: page.revision,
    toRevision: page.revision,
  });
  if (result.error) return <Banner tone="danger">{message(result.error)}</Banner>;
  if (!result.data) return <p role="status">读取三方差异…</p>;
  const parts = result.data.diff.match(
    /^--- 共同底稿\r?\n([\s\S]*?)\r?\n--- 人工版本\r?\n([\s\S]*?)\r?\n\+\+\+ 最新生成\r?\n([\s\S]*)$/,
  );
  return (
    <>
      {parts ? (
        <div className="notes-kn-three-columns">
          {["共同底稿", "人工版本", "新生成"].map((label, index) => (
            <section className="notes-kn-card" key={label}>
              <h3>{label}</h3>
              <pre className="notes-knowledge-memory-text">{parts[index + 1]}</pre>
            </section>
          ))}
        </div>
      ) : (
        <pre className="notes-knowledge-memory-text">{result.data.diff}</pre>
      )}
      {result.data.truncated && <p className="notes-kn-meta">差异已达到默认读取上限。</p>}
    </>
  );
}

function WikiArticle({
  page,
  pages,
  writable,
  select,
  open,
}: {
  page: Page;
  pages: Page[];
  writable: boolean;
  select(id: string | null): void;
  open(path: string, locate?: string): void;
}) {
  const { zone } = useWorkbenchTimeZone();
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
  const versions = useCapability<KnowledgeCapabilityOutput<"wiki.history">>(
    "wiki.history",
    { pageId: page.id },
    { enabled: compare },
  );
  const older =
    versions.data?.find(({ revision, current }) => !current && revision === selectedRevision) ??
    versions.data?.find(({ current }) => !current);
  const historical = page.freshness.state !== "current";
  const [showHistory, setShowHistory] = useState(false);
  const document = useCapability<Read>(
    "knowledge.read",
    {
      ref: page.ref,
      freshness: historical ? "allow_stale" : "required",
    },
    { enabled: !historical || showHistory },
  );
  const article = (!historical || showHistory) && !document.error && !document.isFetching ? document.data : undefined;
  const articleRoot = useRef<HTMLElement>(null);
  const scrollTop = useRef(0);
  useLayoutEffect(() => {
    const pane = articleRoot.current?.closest<HTMLElement>(".notes-wiki-content");
    if (!pane) return;
    if (!article) return;
    // Reading permission and freshness may temporarily remove the body. Restore
    // only the position, never the old content, once the new body has layout.
    const restore = () => {
      pane.scrollTop = scrollTop.current;
      if (pane.scrollTop >= scrollTop.current) observer.disconnect();
    };
    const observer = new ResizeObserver(restore);
    if (scrollTop.current && articleRoot.current) observer.observe(articleRoot.current);
    restore();
    const remember = () => {
      scrollTop.current = pane.scrollTop;
    };
    pane.addEventListener("scroll", remember);
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", remember);
    };
  }, [article]);
  useLayoutEffect(() => {
    setConfirm(false);
    setRef(undefined);
    setShowHistory(false);
  }, [page.freshness.state]);
  const editable = writable && !historical && !!article && !article.historical && article.freshness.state === "current";
  const restorable = editable && older && ["entity", "topic", "relation", "metric"].includes(page.category);
  async function restore() {
    if (!restorable || !older || busy) return;
    setBusy(true);
    setError(null);
    try {
      await engine.call(
        "wiki.restore",
        { ref: older.ref, expectedRevision: page.revision },
        { write: true, intentKey: createPlanIntentId() },
      );
      setConfirm(false);
      setRevision("");
      await cache.invalidateQueries({
        predicate: ({ queryKey: [vaultId, name] }) =>
          vaultId === engine.vaultId &&
          typeof name === "string" &&
          (name.startsWith("wiki.") || name === "knowledge.read"),
      });
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }
  const diff = useCapability<KnowledgeCapabilityOutput<"wiki.diff">>(
    "wiki.diff",
    {
      pageId: page.id,
      fromRevision: older?.revision ?? page.previousRevision ?? page.revision,
      toRevision: page.revision,
    },
    { enabled: compare },
  );
  const text = article?.content;
  const sources = article?.sourceRefs ?? [];
  useEngineEvents(({ type }) => {
    if (type !== "knowledge.policyChanged" && type !== "engine.closing") return;
    setRef(undefined);
    setCompare(false);
    setShowHistory(false);
    setConfirm(false);
  });
  const blocks = text ? generatedBlocks(text) : undefined;
  const generated = blocks?.generated.split(/(?=^## )/m) ?? (text ? [text] : []);
  const authored = [blocks?.before?.trim(), blocks?.after?.trim()].filter(Boolean).join("\n\n");
  const openPage = (path: string) => {
    const target = pages.find((item) => item.path === path);
    if (target) select(target.id);
  };
  return (
    <article ref={articleRoot} className="notes-kn-stack" aria-label={page.title}>
      <header className="notes-kn-stack">
        <div className="notes-knowledge-memory-actions">
          <Badge tone="blue">{category[page.category]}</Badge>
          <Badge tone={page.freshness.state === "current" ? "success" : "warning"}>
            {freshness[page.freshness.state]}
          </Badge>
          {article?.coverage.state === "partial" && <Badge tone="warning">编译集合部分覆盖</Badge>}
        </div>
        <h2>{page.title}</h2>
        <p className="notes-kn-meta">生成于 {formatVaultInstant(page.generatedAt, zone)}</p>
        {page.checkedReason && <p className="notes-kn-meta">{page.checkedReason}</p>}
        {page.freshness.state !== "current" && (
          <Banner>此页需要核对最新来源。最近检查 {formatVaultInstant(page.freshness.checkedAt, zone)}。</Banner>
        )}
        {page.override && <Banner>生成区有人工改动，更新预览中可查三方差异。</Banner>}
        <div className="notes-knowledge-memory-actions">
          {historical && !showHistory && <Button onClick={() => setShowHistory(true)}>查看历史修订</Button>}
          {historical && showHistory && <Badge tone="warning">历史修订 · 只读</Badge>}
          {editable && page.category !== "schema" && page.category !== "usage" && (
            <Button onClick={() => open(page.path)}>打开笔记编辑</Button>
          )}
          {(page.previousRevision || page.override) && (
            <Button onClick={() => setCompare(!compare)}>{compare ? "关闭版本比较" : "版本比较"}</Button>
          )}
        </div>
      </header>
      {compare && (
        <section aria-label="Wiki 版本" className="notes-kn-card">
          <h3>版本历史</h3>
          {versions.error && <p role="alert">{message(versions.error)}</p>}
          {older && (
            <Field label="历史修订" htmlFor={fieldId}>
              <Select id={fieldId} value={older.revision} onChange={(event) => setRevision(event.target.value)}>
                {versions.data
                  ?.filter(({ current }) => !current)
                  .map(({ revision, at, reason }) => (
                    <option key={revision} value={revision}>
                      {formatVaultInstant(at, zone)} · {reason}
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
          {page.override ? (
            <WikiOverride page={page} />
          ) : diff.error ? (
            <Banner tone="danger">{message(diff.error)}</Banner>
          ) : (
            diff.data && <pre className="notes-knowledge-memory-text">{diff.data.diff}</pre>
          )}
        </section>
      )}
      {restorable && older && (
        <Dialog
          compact
          open={confirm}
          busy={busy}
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
      {(!historical || showHistory) && document.error && (
        <p role="alert">{message(document.error)} 请刷新 Wiki 目录后重新选择。</p>
      )}
      {document.isLoading && <p role="status">正在读取页面…</p>}
      <Suspense fallback={<p role="status">正在读取页面…</p>}>
        {generated
          .filter((section) => section.trim())
          .map((section, index) => {
            const picture = section.trimStart().startsWith("## Current picture");
            const refs = sources.filter((reference) => section.includes(`[原句](${reference})`));
            const markdown = refs.reduce((body, reference) => body.replaceAll(`[原句](${reference})`, ""), section);
            return (
              <section key={index} className="notes-kn-card notes-kn-wiki-block" data-picture={picture || undefined}>
                <Badge tone={page.override ? "warning" : "blue"}>
                  {picture ? "Current picture" : page.override ? "人工覆盖" : "生成"}
                </Badge>
                <Article
                  id={page.ref + "-" + index}
                  value={picture ? markdown.replace(/^## Current picture\s*/, "") : markdown}
                  pages={pages}
                  onOpenPath={openPage}
                />
                {refs.length > 0 && (
                  <div className="notes-knowledge-memory-actions">
                    {refs.map((reference) => (
                      <Button key={reference} variant="ghost" onClick={() => setRef(reference)}>
                        打开来源 {sources.indexOf(reference) + 1}
                      </Button>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        {authored && (
          <section className="notes-kn-card notes-kn-wiki-block" data-authored>
            <Badge>人工块</Badge>
            <Article id={page.ref + "-authored"} value={authored} pages={pages} onOpenPath={openPage} />
          </section>
        )}
      </Suspense>
      {sources.length > 0 &&
        !generated.some((section) => sources.some((reference) => section.includes(`[原句](${reference})`))) && (
          <section className="notes-kn-card">
            <h3>来源与修订</h3>
            <div className="notes-knowledge-memory-actions">
              {sources.map((reference, index) => (
                <Button key={reference} onClick={() => setRef(reference)}>
                  打开来源 {index + 1}
                </Button>
              ))}
            </div>
          </section>
        )}
      {article?.truncated && <p role="status">预览已达到默认读取上限。{editable && "打开笔记可查看全文。"}</p>}
      <DialogPresence>
        {(presentation) =>
          ref &&
          sources.includes(ref) && (
            <SourcePanel
              presentation={presentation}
              key={ref}
              reference={ref}
              historical={historical || !!article?.historical}
              close={() => setRef(undefined)}
              open={open}
            />
          )
        }
      </DialogPresence>
    </article>
  );
}

function SourcePanel({
  presentation,
  reference,
  close,
  open,
  historical,
}: { reference: KnowledgeRef; historical: boolean; close(): void; open(path: string, locate?: string): void } & {
  presentation?: DialogPresentation;
}) {
  const result = useCapability<Read>("knowledge.read", {
    ref: reference,
    freshness: historical ? "allow_stale" : "required",
  });
  const item = result.error ? undefined : result.data;
  const properties = item?.sourceProperties;
  const [original, setOriginal] = useState(false);
  const sourceRef = item?.contentKind === "evidence" ? item.sourceRefs[0] : undefined;
  const source = useCapability<Read>(
    "knowledge.read",
    { ref: sourceRef, freshness: historical || item?.historical ? "allow_stale" : "required" },
    { enabled: original && !!sourceRef },
  );
  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      wide
      title={item?.title ?? "引用来源"}
      ariaLabel="引用来源"
      onClose={close}
      actions={
        <>
          <Button onClick={close}>关闭来源</Button>
          {sourceRef && <Button onClick={() => setOriginal(true)}>读取原文修订</Button>}
        </>
      }
    >
      <div className="notes-kn-stack">
        <p className="notes-wiki-path">引用修订 {decodeKnowledgeRef(reference).revision}</p>
        {result.error && <p role="alert">{message(result.error)}</p>}
        {properties && (
          <Suspense fallback={null}>
            <EditorRoot>
              <Properties
                text={properties.text}
                heading="属性"
                managedKeys={properties.managedKeys}
                managedHint="知识系统受管属性"
              />
            </EditorRoot>
          </Suspense>
        )}
        {item?.freshness.state === "stale" && <p>引用来自旧修订。</p>}
        {item?.content && (
          <blockquote className="notes-kn-quote notes-knowledge-memory-text">{item.content}</blockquote>
        )}
        {original && source.error && <Banner tone="danger">{message(source.error)}</Banner>}
        {original && !source.error && source.data?.content && (
          <pre className="notes-knowledge-memory-text">{source.data.content}</pre>
        )}
        {original &&
          !historical &&
          !item?.historical &&
          !source.error &&
          source.data?.path &&
          !source.data.historical &&
          source.data.freshness.state === "current" && (
            <Button onClick={() => open(source.data!.path!, item?.content)}>在来源笔记中定位</Button>
          )}
      </div>
    </Dialog>
  );
}

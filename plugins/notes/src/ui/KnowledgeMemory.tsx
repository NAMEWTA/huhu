import {
  decodeKnowledgeRef,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeReadItem,
  type KnowledgeRef,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  DialogPresence,
  type DialogPresentation,
  ActionMenu,
  Badge,
  CrossfadeSwitch,
  Banner,
  Button,
  ChoiceSwitch,
  Dialog,
  EmptyState,
  Field,
  FormDialog,
  IconButton,
  SearchBox,
  Select,
} from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { DataTable, type DataTableColumn } from "@huhu/ui/data-table";
import { MasterDetailPane, type MasterDetailLayout } from "@huhu/ui/master-detail";
import { buildDiffRows } from "@huhu/ui/diff-model";
import {
  useWorkbenchTimeZone,
  CapabilityError,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
} from "@huhu/workbench";
import {
  ArrowUpRight,
  Brain,
  Check,
  Clock3,
  Cpu,
  Database,
  Filter,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Quote,
  Search,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ForgetMemory, ForgottenMemory, MemoryTimeline, TimeQueryField } from "./KnowledgeLifecycle.js";
import { KnowledgeSkillsPanel, ProposeSkill } from "./KnowledgeSkills.js";
import { KnowledgeCore, KnowledgeReference, KnowledgeSearch } from "./KnowledgeSearch.js";
import { KnowledgeSources } from "./KnowledgeSources.js";
import {
  DETAIL_BREAKPOINT,
  DETAIL_MASTER_WIDTH,
  KnowledgeFilter,
  KnowledgeTabs,
  MemoryStateBadge,
  MemoryTypeBadge,
  memoryStatus,
  memoryStates,
  memoryTypes as types,
} from "./KnowledgeControls.js";
import { KnowledgeAgent } from "./KnowledgeAgent.js";

type Result = KnowledgeCapabilityOutput<"knowledge.search">;
type Details = KnowledgeCapabilityOutput<"knowledge.read">;
type SourceList = KnowledgeCapabilityOutput<"knowledge.sources.list">;
type Source = SourceList["sources"][number];
type MemoryType = NonNullable<KnowledgeReadItem["memoryType"]>;
const utcDay = (value: string | null) => (value ? value + "T00:00:00Z" : null);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
type SourceSelection = NonNullable<KnowledgeCapabilityInput<"memory.remember">["sourceSelection"]>;
export type RememberDraft = {
  text: string;
  sourcePath?: string;
  sourceRef?: KnowledgeRef;
  selection?: Omit<SourceSelection, "ref">;
};

export function RememberMemory({
  draft,
  close,
  saved,
}: {
  draft: RememberDraft;
  close(): void;
  saved(ref: KnowledgeRef): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const id = useId();
  const [statement, setStatement] = useState(draft.text);
  const [type, setType] = useState<MemoryType>("decision");
  const [project, setProject] = useState("");
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [core, setCore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const savedReference = useRef<KnowledgeRef | null>(null);
  const [error, setError] = useState<string | null>(null);
  const invalidDate = !!(start && end && start >= end);
  const timeUnavailable = !zone && !!(start || end);

  async function submit() {
    if (!open || busy || !statement.trim() || invalidDate || timeUnavailable) return;
    setBusy(true);
    setError(null);
    try {
      const sourceRefs = draft.sourceRef ? [draft.sourceRef] : [];
      if (draft.sourcePath && !sourceRefs.length) {
        const raw = await engine.call<Result>("knowledge.search", { query: draft.sourcePath, view: "raw", limit: 1 });
        const ref = raw.hits.find((hit) => hit.path === draft.sourcePath)?.ref;
        if (!ref) throw new Error("找不到当前来源修订，请先保存原文后再试");
        sourceRefs.push(ref);
      }
      const result = await engine.call<KnowledgeCapabilityOutput<"memory.remember">>(
        "memory.remember",
        {
          statement,
          type,
          scope: project.trim() ? { projectId: project.trim() } : {},
          sourceRefs,
          validFrom: utcDay(start),
          validTo: utcDay(end),
          core,
          ...(draft.selection && sourceRefs[0] && { sourceSelection: { ...draft.selection, ref: sourceRefs[0] } }),
        },
        { write: true },
      );
      if (!result.ref) throw new Error("未收到已保存的记忆引用");
      savedReference.current = result.ref;
      setOpen(false);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog
      open={open}
      busy={busy}
      title="记住"
      testId="knowledge-remember"
      error={error}
      onClose={() => setOpen(false)}
      onClosed={() => {
        if (savedReference.current) saved(savedReference.current);
        else close();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      actions={(form) => (
        <>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            取消
          </Button>
          <Button variant="primary" form={form} type="submit" loading={busy} disabled={invalidDate || timeUnavailable}>
            写入记忆
          </Button>
        </>
      )}
      main={
        <>
          <Field label="记忆内容" htmlFor={id + "-statement"}>
            <textarea
              id={id + "-statement"}
              className="hu-input"
              rows={5}
              required
              maxLength={8000}
              value={statement}
              onChange={(event) => setStatement(event.target.value)}
            />
          </Field>
          <div className="notes-knowledge-fields">
            <Field label="类型" htmlFor={id + "-type"}>
              <Select id={id + "-type"} value={type} onChange={(event) => setType(event.target.value as MemoryType)}>
                {Object.entries(types).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="项目" htmlFor={id + "-project"}>
              <input
                id={id + "-project"}
                className="hu-input"
                value={project}
                onChange={(event) => setProject(event.target.value)}
              />
            </Field>
          </div>
          {zone ? (
            <div className="notes-knowledge-fields">
              <CalendarDateField label="有效起" showLabel timeZone={zone} value={start} onChange={setStart} />
              <CalendarDateField label="有效至" showLabel timeZone={zone} value={end} onChange={setEnd} />
            </div>
          ) : (
            <p role="status">时间暂不可用，请在全局设置中检查时区。</p>
          )}
          {invalidDate && (
            <p role="alert" className="hu-field-error">
              结束日期须晚于起始日期。
            </p>
          )}
          <div className="notes-kn-switch-row">
            <ChoiceSwitch label="加入核心记忆" checked={core} onChange={setCore} /> 加入核心记忆
          </div>
        </>
      }
      aside={
        <section className="notes-knowledge-memory-preview" aria-label="记忆预览">
          <h3>将写入的记忆</h3>
          <dl>
            <dt>文件</dt>
            <dd>Memories / Markdown</dd>
            <dt>类型</dt>
            <dd>{types[type]}</dd>
            <dt>范围</dt>
            <dd>{project.trim() || "当前资料库"}</dd>
            <dt>来源</dt>
            <dd>{draft.sourcePath || "手动输入"}</dd>
            {draft.selection && (
              <>
                <dt>来源原句</dt>
                <dd>{draft.selection.quote}</dd>
              </>
            )}
            <dt>有效时间</dt>
            <dd>
              {start ? formatVaultInstant(utcDay(start), zone, { includeYear: true }) : "未指定"} 至{" "}
              {end ? formatVaultInstant(utcDay(end), zone, { includeYear: true }) : "未指定"}
            </dd>
          </dl>
          <p>{statement || "输入可独立阅读的事实或决定。"}</p>
        </section>
      }
    />
  );
}

type Hit = Result["hits"][number];
const reviewQuery = { view: "memory", query: "*", reviewOnly: true, limit: 20 } as const;

export function usePendingMemories(enabled: boolean) {
  const engine = useEngine();
  const allowed = enabled && engine.endpoint.host.kind === "desktop";
  const result = useCapability<Result>("knowledge.search", reviewQuery, { enabled: allowed });
  if (!allowed || result.error || !result.data || result.isFetching) return 0;
  const count = result.data.hits.filter(({ trust }) => trust.status === "candidate").length;
  if (result.data.nextCursor || result.data.budget.budgetExceeded) return count ? count + "+" : "未计完";
  return count && result.data.index.partial ? count + "+" : count;
}

const columns: DataTableColumn<Hit>[] = [
  {
    id: "title",
    header: "内容",
    cell: (row) => (
      <span className="notes-kn-truncate" title={row.title}>
        {row.snippet || row.title}
      </span>
    ),
  },
  { id: "type", header: "类型", width: 76, cell: (row) => <MemoryTypeBadge item={row} /> },
  { id: "state", header: "状态", width: 88, cell: (row) => <MemoryStateBadge item={row} /> },
];

function sourceFor(item: KnowledgeReadItem, sources: ReadonlyMap<string, Source>) {
  for (const ref of item.sourceRefs) {
    const source = sources.get(decodeKnowledgeRef(ref).id);
    if (source) return source;
  }
}

function describeSource(source: Source | undefined, fallback: string) {
  if (source?.locator.kind === "session")
    return source.locator.session.machine + " · " + source.locator.session.provider;
  if (source?.locator.kind === "vault") return source.locator.path;
  return fallback;
}

function reviewColumns(sources: ReadonlyMap<string, Source>): DataTableColumn<Hit>[] {
  return [
    { ...columns[0]!, header: "候选内容" },
    columns[1]!,
    {
      id: "origin",
      header: "来源",
      width: 110,
      cell: (row) => {
        const description = describeSource(sourceFor(row, sources), row.sourceRefs.length ? "已引用" : "手动提案");
        return (
          <span className="notes-kn-truncate" title={description}>
            {description}
          </span>
        );
      },
    },
    {
      id: "flag",
      header: "标记",
      width: 92,
      cell: (row) =>
        row.trust.epistemic === "disputed" || row.evidence.some(({ relation }) => relation === "contradicts") ? (
          <Badge tone="warning">冲突</Badge>
        ) : row.evidenceStatus === "verified" ? (
          "—"
        ) : (
          <Badge>待核证据</Badge>
        ),
    },
  ];
}
type MemoryPage = "list" | "review" | "search" | "sources" | "agent" | "core" | "skills";
type ScopeFields = { projectId: string; userId: string; agentId: string; teamId: string };
const scopeFields = { projectId: "项目", userId: "用户", agentId: "Agent", teamId: "团队" } satisfies Record<
  keyof ScopeFields,
  string
>;
const emptyScope = { projectId: "", userId: "", agentId: "", teamId: "" };

export function KnowledgeMemoryPanel({
  writable,
  pendingCount,
  canReview: reviewGranted,
  sourceAction,
  selection,
  searchRequest,
  select,
  remember,
  open,
  openGateway,
}: {
  writable: boolean;
  pendingCount: number | string;
  canReview: boolean;
  sourceAction(path: string, action: "purposes" | "delete"): void;
  selection: KnowledgeRef | undefined;
  searchRequest?: { query: string; sequence: number } | undefined;
  select(ref: KnowledgeRef | undefined): void;
  remember(): void;
  open(path: string, locate?: string): void;
  openGateway?(): void;
}) {
  const engine = useEngine();
  const id = useId();
  const [page, setPage] = useState<MemoryPage>(searchRequest ? "search" : "list");
  const [visited, setVisited] = useState<ReadonlySet<MemoryPage>>(() => new Set([page]));
  if (!visited.has(page)) setVisited(new Set([...visited, page]));
  const [more, setMore] = useState(false);
  const [moreAnchor, setMoreAnchor] = useState<HTMLButtonElement | null>(null);
  const [showForgotten, setShowForgotten] = useState(false);
  const skillDrafts = useCapability<KnowledgeCapabilityOutput<"memory.skills.list">>("memory.skills.list", {
    limit: 20,
  });
  const skillCount = skillDrafts.error
    ? 0
    : (skillDrafts.data?.skills.filter(({ state, reason }) => state === "draft" || reason === "unapproved-edit")
        .length ?? 0);
  const cleanup = useCapability<KnowledgeCapabilityOutput<"memory.cleanup.list">>(
    "memory.cleanup.list",
    {},
    { enabled: writable },
  );
  const snapshot = useCapability<KnowledgeCapabilityOutput<"knowledge.context.get">>(
    "knowledge.context.get",
    {},
    { enabled: page === "list" },
  );
  const coreIds = new Set(
    snapshot.error
      ? []
      : snapshot.data?.items.filter(({ contentKind }) => contentKind === "memory").map(({ id }) => id),
  );
  useEffect(() => {
    if (searchRequest) {
      select(undefined);
      setPage("search");
    }
  }, [searchRequest, select]);
  const [kind, setKind] = useState("");
  const [machine, setMachine] = useState("");
  const [provider, setProvider] = useState("");
  const queryPage = page === "review" ? "review" : "list";
  const [queries, setQueries] = useState({ list: "", review: "" });
  const query = queries[queryPage];
  const setQuery = (value: string) => setQueries((current) => ({ ...current, [queryPage]: value }));
  const [state, setState] = useState("");
  const [layer, setLayer] = useState("");
  const [scopeInput, setScope] = useState<ScopeFields>(emptyScope);
  const [notice, setNotice] = useState("");
  const [reviewSelection, setReviewSelection] = useState<ReadonlySet<string>>(new Set());
  const [batch, setBatch] = useState<{ action: "accept" | "reject"; rows: KnowledgeReadItem[] }>();
  const [skillId, setSkillId] = useState<string>();
  const [cleanupId, setCleanupId] = useState<string>();
  const [validAt, setValidAt] = useState<string | null>(null);
  const [knownAt, setKnownAt] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string>();
  const listRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<MasterDetailLayout>("split");
  const canReview = reviewGranted && writable && engine.endpoint.host.kind === "desktop";
  const reviewing = canReview && page === "review";
  const changeCursor = (next?: string) => {
    setCursor(next);
    select(undefined);
    setBatch(undefined);
    setReviewSelection(new Set());
  };
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    changeCursor();
    setReviewSources([]);
    setNotice("");
    if (reviewing) setPage("list");
  });
  useEffect(() => {
    if (page !== "review" || canReview) return;
    setPage("list");
    setCursor(undefined);
    setBatch(undefined);
    select(undefined);
  }, [page, canReview, select]);
  const [reviewSources, setReviewSources] = useState<readonly Source[]>([]);
  const [sourceError, setSourceError] = useState(false);
  const [sourceRequest, retrySources] = useState(0);
  useEffect(() => {
    setSourceError(false);
    if (!reviewing) {
      setReviewSources([]);
      return;
    }
    let cancelled = false;
    const collected: Source[] = [];
    void (async () => {
      const cursors = new Set<string>();
      let next: string | undefined;
      while (!cancelled) {
        const chunk = await engine.call<SourceList>("knowledge.sources.list", {
          limit: 20,
          ...(next && { cursor: next }),
        });
        if (cancelled) return;
        collected.push(...chunk.sources);
        if (!chunk.nextCursor) break;
        if (cursors.has(chunk.nextCursor)) throw new Error("来源分页没有进展");
        cursors.add(chunk.nextCursor);
        next = chunk.nextCursor;
      }
      if (!cancelled) setReviewSources(collected);
    })().catch(() => {
      if (!cancelled) {
        setReviewSources(collected);
        setSourceError(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [engine, reviewing, sourceRequest]);
  const sourceMap = new Map(reviewSources.map((row) => [row.sourceId, row]));
  const sessionSources = [...sourceMap.values()].flatMap((row) =>
    row.locator.kind === "session" ? [row.locator.session] : [],
  );
  const machines = [...new Set(sessionSources.map(({ machine }) => machine))];
  const providers = [
    ...new Set(sessionSources.filter((row) => !machine || row.machine === machine).map(({ provider }) => provider)),
  ];
  const scope = Object.fromEntries(
    Object.entries(scopeInput)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value),
  );
  const input = {
    ...(reviewing ? reviewQuery : { view: "memory", limit: 20 }),
    query: query.trim() || "*",
    ...(!reviewing && {
      ...(Object.keys(scope).length > 0 && { scope }),
      ...(validAt && { validAt }),
      ...(knownAt && { knownAt }),
    }),
    ...(cursor && { cursor }),
  };
  const results = useCapability<Result>("knowledge.search", input, {
    enabled: (page === "list" && !showForgotten) || reviewing,
  });
  const rows = results.error || results.isFetching ? [] : (results.data?.hits ?? []);
  const shown = rows.filter((row) => {
    if (row.corpus !== "memory" || (kind && row.memoryType !== kind)) return false;
    if (reviewing) {
      if (row.trust.status !== "candidate") return false;
      if (!machine && !provider) return true;
      return row.sourceRefs.some((ref) => {
        const locator = sourceMap.get(decodeKnowledgeRef(ref).id)?.locator;
        return (
          locator?.kind === "session" &&
          (!machine || locator.session.machine === machine) &&
          (!provider || locator.session.provider === provider)
        );
      });
    }
    if (row.trust.status !== "active" && row.trust.status !== "superseded") return false;
    if (state ? memoryStatus(row) !== state : row.trust.status === "superseded" && !validAt && !knownAt) return false;
    return !layer || coreIds.has(row.id) === (layer === "core");
  });
  const checked = shown.filter(({ ref }) => reviewSelection.has(ref));
  const canLoad = !results.error && (results.isFetching || Boolean(shown.length));
  const clear = () => {
    setQuery("");
    setKind("");
    setMachine("");
    setProvider("");
    setState("");
    setLayer("");
    setScope(emptyScope);
    setValidAt(null);
    setKnownAt(null);
    changeCursor();
  };
  const changePage = (next: MemoryPage) => {
    setPage(next);
    changeCursor();
  };
  const primaryPage = page === "list" || page === "review" || page === "search" ? page : null;
  const detailOpen = !!selection && (reviewing || (page === "list" && !showForgotten));
  const closeDetail = () => select(undefined);
  const forgottenCount = cleanup.error ? 0 : (cleanup.data?.length ?? 0);
  return (
    <section className="notes-knowledge-memory" role="tabpanel" aria-label="记忆" data-testid="knowledge-memory">
      <div className="notes-kn-subbar">
        <KnowledgeTabs
          label="记忆功能"
          value={primaryPage ?? "more"}
          tabs={[
            { id: "list", label: "记忆", icon: Brain },
            ...(canReview
              ? [{ id: "review" as const, label: "审核队列", icon: Check, count: pendingCount, emphasis: true }]
              : []),
            { id: "search", label: "检索", icon: Search },
          ]}
          onChange={(value) => {
            if (value !== "more") changePage(value);
          }}
        />
        <IconButton
          ref={setMoreAnchor}
          icon={MoreHorizontal}
          label="更多记忆功能"
          aria-haspopup="menu"
          aria-expanded={more}
          onClick={() => setMore(!more)}
        />
        <ActionMenu
          anchor={moreAnchor}
          open={more}
          onOpenChange={setMore}
          align="end"
          label="更多记忆功能"
          items={[
            { id: "core", label: "核心记忆", icon: Layers, run: () => changePage("core") },
            {
              id: "skills",
              label: skillCount ? `技能草案（${skillCount}）` : "技能草案",
              icon: Zap,
              run: () => changePage("skills"),
            },
            { id: "sources", label: "来源", icon: Database, run: () => changePage("sources") },
            { id: "agent", label: "智能体接入", icon: Cpu, run: () => changePage("agent") },
          ]}
        />
      </div>
      <CrossfadeSwitch
        className="notes-view-switch"
        activeKey={page === "review" ? "list" : page}
        panes={[
          ...(visited.has("list") || visited.has("review")
            ? [
                {
                  key: "list",
                  node: (
                    <div className="notes-kn-panel" role="tabpanel" aria-label={reviewing ? "审核队列" : "记忆"}>
                      <MasterDetailPane
                        className="notes-kn-pane"
                        masterClassName="notes-kn-master"
                        breakpoint={DETAIL_BREAKPOINT}
                        masterWidth={DETAIL_MASTER_WIDTH}
                        open={detailOpen}
                        onBack={closeDetail}
                        backLabel={reviewing ? "审核队列" : "记忆列表"}
                        resolveReturnFocus={() =>
                          listRef.current?.querySelector<HTMLElement>('tr[tabindex="0"]') ??
                          listRef.current?.querySelector<HTMLElement>("input")
                        }
                        onLayoutChange={setLayout}
                        testId="knowledge-memory-pane"
                        master={
                          <div ref={listRef} className="notes-kn-list">
                            <div className="notes-kn-toolbar notes-memory-toolbar">
                              {(!showForgotten || reviewing) && (
                                <div className="notes-memory-query">
                                  <SearchBox
                                    controlSize="compact"
                                    label={reviewing ? "搜索候选" : "搜索记忆"}
                                    placeholder={reviewing ? "搜索候选…" : "搜索记忆…"}
                                    value={query}
                                    onChange={(value) => {
                                      setQuery(value);
                                      changeCursor();
                                    }}
                                  />
                                </div>
                              )}
                              {!reviewing && writable && (
                                <div className="notes-kn-toolbar-end">
                                  <div className="notes-kn-switch-row">
                                    <ChoiceSwitch
                                      checked={showForgotten}
                                      label="显示已遗忘"
                                      onChange={(value) => {
                                        setShowForgotten(value);
                                        select(undefined);
                                      }}
                                    />
                                    <span>已遗忘 {forgottenCount} 条</span>
                                  </div>
                                  <Button controlSize="compact" icon={Plus} variant="primary" onClick={remember}>
                                    新建记忆
                                  </Button>
                                </div>
                              )}
                              {(!showForgotten || reviewing) && (
                                <div
                                  className="notes-kn-filters"
                                  role="group"
                                  aria-label={reviewing ? "筛选候选" : "筛选记忆"}
                                >
                                  <div className="notes-memory-fields">
                                    <Select
                                      controlSize="compact"
                                      aria-label="类型"
                                      value={kind}
                                      onChange={(event) => {
                                        setKind(event.target.value);
                                        changeCursor();
                                      }}
                                    >
                                      <option value="">类型</option>
                                      {Object.entries(types).map(([value, label]) => (
                                        <option key={value} value={value}>
                                          {label}
                                        </option>
                                      ))}
                                    </Select>
                                    {reviewing && machines.length > 0 && (
                                      <>
                                        <Select
                                          controlSize="compact"
                                          aria-label="来源机器"
                                          value={machine}
                                          onChange={(event) => {
                                            setMachine(event.target.value);
                                            changeCursor();
                                            setProvider("");
                                          }}
                                        >
                                          <option value="">来源机器</option>
                                          {machines.map((name) => (
                                            <option key={name} value={name}>
                                              {name}
                                            </option>
                                          ))}
                                        </Select>
                                        <Select
                                          controlSize="compact"
                                          aria-label="模型服务商"
                                          value={provider}
                                          onChange={(event) => {
                                            setProvider(event.target.value);
                                            changeCursor();
                                          }}
                                        >
                                          <option value="">模型服务商</option>
                                          {providers.map((name) => (
                                            <option key={name} value={name}>
                                              {name}
                                            </option>
                                          ))}
                                        </Select>
                                      </>
                                    )}
                                    {!reviewing && (
                                      <>
                                        <Select
                                          controlSize="compact"
                                          aria-label="状态"
                                          value={state}
                                          onChange={(event) => {
                                            setState(event.target.value);
                                            changeCursor();
                                          }}
                                        >
                                          <option value="">状态</option>
                                          {(["active", "disputed", "superseded"] as const).map((value) => (
                                            <option key={value} value={value}>
                                              {memoryStates[value]}
                                            </option>
                                          ))}
                                        </Select>
                                        <Select
                                          controlSize="compact"
                                          aria-label="层级"
                                          value={layer}
                                          onChange={(event) => {
                                            setLayer(event.target.value);
                                            changeCursor();
                                          }}
                                        >
                                          <option value="">层级</option>
                                          <option value="core">核心记忆</option>
                                          <option value="retrievable">可检索</option>
                                        </Select>
                                      </>
                                    )}
                                  </div>
                                  {!reviewing && (
                                    <div className="notes-memory-advanced">
                                      <KnowledgeFilter
                                        label="范围"
                                        icon={Filter}
                                        active={Object.keys(scope).length > 0}
                                        value={scopeInput}
                                        onApply={(next) => {
                                          setScope(next);
                                          changeCursor();
                                        }}
                                      >
                                        {(draft, patch) =>
                                          (Object.keys(scopeFields) as (keyof ScopeFields)[]).map((key) => (
                                            <Field key={key} label={scopeFields[key]} htmlFor={id + key}>
                                              <input
                                                className="hu-input"
                                                id={id + key}
                                                value={draft[key]}
                                                onChange={(event) => patch({ [key]: event.target.value })}
                                              />
                                            </Field>
                                          ))
                                        }
                                      </KnowledgeFilter>
                                      <KnowledgeFilter
                                        label="时点"
                                        icon={Clock3}
                                        active={!!(validAt || knownAt)}
                                        value={{ validAt, knownAt }}
                                        onApply={(next) => {
                                          setValidAt(next.validAt);
                                          setKnownAt(next.knownAt);
                                          changeCursor();
                                        }}
                                      >
                                        {(draft, patch) => (
                                          <>
                                            <TimeQueryField
                                              label="当时有效"
                                              value={draft.validAt}
                                              set={(value) => patch({ validAt: value })}
                                            />
                                            <TimeQueryField
                                              label="记录时间"
                                              value={draft.knownAt}
                                              set={(value) => patch({ knownAt: value })}
                                            />
                                          </>
                                        )}
                                      </KnowledgeFilter>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            {showForgotten && !reviewing ? (
                              <ForgottenMemory selected={cleanupId} select={setCleanupId} />
                            ) : (
                              <>
                                {reviewing && sourceError && (
                                  <Banner
                                    tone="warning"
                                    action={<Button onClick={() => retrySources((n) => n + 1)}>重试</Button>}
                                  >
                                    来源未全部读出，按机器和服务商筛选时可能遗漏候选。
                                  </Banner>
                                )}
                                {results.error && <Banner tone="danger">{message(results.error)}</Banner>}
                                {canLoad ? (
                                  <DataTable
                                    label={reviewing ? "待审核记忆" : "记忆列表"}
                                    rows={shown}
                                    columns={reviewing ? reviewColumns(sourceMap) : columns}
                                    rowKey={(row) => row.ref}
                                    selectedKey={selection ?? null}
                                    onOpen={(row) => select(row.ref)}
                                    onSelect={(row) => select(row.ref)}
                                    {...(reviewing &&
                                      writable && {
                                        selection: {
                                          keys: new Set(checked.map(({ ref }) => ref)),
                                          onChange: setReviewSelection,
                                          actions: (
                                            <div className="notes-knowledge-memory-actions">
                                              <Button onClick={() => setBatch({ action: "accept", rows: checked })}>
                                                批量接纳…
                                              </Button>
                                              <Button onClick={() => setBatch({ action: "reject", rows: checked })}>
                                                批量拒绝…
                                              </Button>
                                            </div>
                                          ),
                                        },
                                      })}
                                    loading={results.isFetching}
                                  />
                                ) : (
                                  !results.error && (
                                    <div className="notes-kn-empty">
                                      <EmptyState
                                        icon={Brain}
                                        title={
                                          results.data?.nextCursor
                                            ? "本页没有匹配项，请查看下一页"
                                            : cursor
                                              ? "本页没有匹配项"
                                              : reviewing && results.data?.budget.budgetExceeded
                                                ? "待审核记忆超出本次读取上限"
                                                : reviewing
                                                  ? "没有待审核记忆"
                                                  : "没有匹配的记忆"
                                        }
                                        action={
                                          query ||
                                          kind ||
                                          machine ||
                                          provider ||
                                          state ||
                                          layer ||
                                          Object.keys(scope).length ||
                                          validAt ||
                                          knownAt ? (
                                            <Button onClick={clear}>清除筛选</Button>
                                          ) : undefined
                                        }
                                      />
                                    </div>
                                  )
                                )}
                                {!results.error && results.data?.budget.budgetExceeded && (
                                  <p className="notes-kn-meta" role="status">
                                    已达到默认读取上限，请缩小搜索范围。
                                  </p>
                                )}
                                {(results.data?.nextCursor || cursor) && (
                                  <div className="notes-kn-toolbar">
                                    {cursor && <Button onClick={() => changeCursor()}>返回第一页</Button>}
                                    {!results.error && results.data?.nextCursor && (
                                      <Button onClick={() => changeCursor(results.data?.nextCursor)}>下一页</Button>
                                    )}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        }
                        detail={
                          detailOpen && selection ? (
                            <MemoryDetails
                              key={selection}
                              reviewing={reviewing}
                              historical={
                                !reviewing &&
                                Boolean(validAt || knownAt || rows.find(({ ref }) => ref === selection)?.historical)
                              }
                              reference={selection}
                              writable={writable}
                              select={(ref) => {
                                if (reviewing) changeCursor();
                                else select(ref);
                              }}
                              close={closeDetail}
                              showClose={layout === "split"}
                              core={coreIds.has(decodeKnowledgeRef(selection).id)}
                              sources={sourceMap}
                              open={open}
                              sourceAction={sourceAction}
                              notice={setNotice}
                              skill={(id) => {
                                setSkillId(id);
                                select(undefined);
                                setPage("skills");
                              }}
                              forgotten={(id) => {
                                setCleanupId(id);
                                select(undefined);
                                setShowForgotten(true);
                                setPage("list");
                              }}
                            />
                          ) : (
                            <div className="notes-kn-empty">
                              <EmptyState
                                icon={Brain}
                                title={
                                  showForgotten && !reviewing
                                    ? "已遗忘的记忆没有详情"
                                    : reviewing
                                      ? "选择一条候选查看详情"
                                      : "选择一条记忆查看详情"
                                }
                              />
                            </div>
                          )
                        }
                      />
                    </div>
                  ),
                },
              ]
            : []),
          ...(visited.has("search")
            ? [
                {
                  key: "search",
                  node: (
                    <div className="notes-kn-panel" role="tabpanel" aria-label="检索">
                      <KnowledgeSearch
                        key={searchRequest?.sequence ?? "search"}
                        initialQuery={searchRequest?.query}
                        open={open}
                      />
                    </div>
                  ),
                },
              ]
            : []),
          ...(visited.has("sources")
            ? [
                {
                  key: "sources",
                  node: (
                    <div className="notes-kn-panel" role="tabpanel" aria-label="来源">
                      <KnowledgeSources writable={writable} />
                    </div>
                  ),
                },
              ]
            : []),
          ...(visited.has("agent")
            ? [
                {
                  key: "agent",
                  node: (
                    <div className="notes-kn-panel" role="tabpanel" aria-label="智能体接入">
                      <KnowledgeAgent writable={writable} {...(openGateway && { openGateway })} />
                    </div>
                  ),
                },
              ]
            : []),
          ...(visited.has("core")
            ? [
                {
                  key: "core",
                  node: (
                    <div className="notes-kn-panel" role="tabpanel" aria-label="核心记忆">
                      <KnowledgeCore writable={writable} />
                    </div>
                  ),
                },
              ]
            : []),
          ...(visited.has("skills")
            ? [
                {
                  key: "skills",
                  node: (
                    <div className="notes-kn-panel" role="tabpanel" aria-label="技能草案">
                      <KnowledgeSkillsPanel writable={writable} selected={skillId} select={setSkillId} />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
      {notice && (
        <p className="notes-knowledge-memory-notice" role="status">
          {notice}
        </p>
      )}
      <DialogPresence key={String(writable)}>
        {(presentation) =>
          batch &&
          reviewing && (
            <BatchReview
              presentation={presentation}
              action={batch.action}
              rows={batch.rows}
              close={() => setBatch(undefined)}
              completed={(count) => {
                setCursor(undefined);
                select(undefined);
                setReviewSelection(new Set());
                setNotice(count + (batch.action === "accept" ? " 条候选已接纳。" : " 条候选已拒绝。"));
              }}
            />
          )
        }
      </DialogPresence>
    </section>
  );
}

function needsIndividualReview(row: KnowledgeReadItem) {
  return row.trust.epistemic === "disputed" || row.evidenceStatus !== "verified";
}

function BatchReview({
  presentation,
  action,
  rows,
  close,
  completed,
}: { action: "accept" | "reject"; rows: KnowledgeReadItem[]; close(): void; completed(count: number): void } & {
  presentation?: DialogPresentation;
}) {
  const api = useEngine();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>();
  const cancel = useRef<HTMLButtonElement>(null);
  const eligible = rows.filter((row) => !needsIndividualReview(row));
  const excluded = rows.filter(needsIndividualReview);
  const label = action === "accept" ? "接纳" : "拒绝";

  async function apply() {
    if (busy || errors || eligible.length === 0) return;
    setBusy(true);
    const failures: string[] = [];
    for (const row of eligible) {
      try {
        const current = await api.call<Details>("knowledge.read", { ref: row.ref });
        if (current.trust.status !== "candidate" || needsIndividualReview(current))
          throw new Error("当前修订需要逐条审核");
        await api.call(
          "memory.review",
          {
            ref: row.ref,
            expectedRevision: row.revision,
            action,
            ...(action === "accept" && { resolution: "keep" }),
          },
          { write: true },
        );
      } catch (failure) {
        failures.push(row.title + " · " + message(failure));
      }
    }
    await cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
    completed(eligible.length - failures.length);
    setBusy(false);
    if (failures.length) setErrors(failures);
    else close();
  }

  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      title={"批量" + label + "候选"}
      initialFocusRef={cancel}
      onClose={() => {
        if (!busy) close();
      }}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={close}>
            {errors ? "关闭" : "取消"}
          </Button>
          {!errors && (
            <Button variant="primary" disabled={!eligible.length} loading={busy} onClick={() => void apply()}>
              确认{label}
            </Button>
          )}
        </>
      }
    >
      {!errors && (
        <p>
          本次将{label} {eligible.length} 条候选。
        </p>
      )}
      {excluded.length > 0 && (
        <>
          <p>有争议或证据待核对的候选需要逐条审核。</p>
          <ul>
            {excluded.map((row) => (
              <li key={row.ref}>{row.title}</li>
            ))}
          </ul>
        </>
      )}
      {errors && (
        <div role="alert">
          <p>{errors.length} 条候选未处理。</p>
          <ul>
            {errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

function MemoryDetails({
  reference,
  historical,
  reviewing,
  writable: mayWrite,
  select,
  close,
  showClose,
  core,
  sources,
  sourceAction,
  open,
  notice,
  skill,
  forgotten,
}: {
  reference: KnowledgeRef;
  historical: boolean;
  reviewing: boolean;
  writable: boolean;
  select(ref: KnowledgeRef | undefined): void;
  close(): void;
  /** The pane's own back button replaces the close button when the detail is pushed over the list. */
  showClose: boolean;
  core: boolean;
  sources: ReadonlyMap<string, Source>;
  sourceAction(path: string, action: "purposes" | "delete"): void;
  open(path: string, locate?: string): void;
  notice(text: string): void;
  skill(id: string): void;
  forgotten(id: string): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const api = useEngine();
  const qc = useQueryClient();
  const details = useCapability<Details>("knowledge.read", {
    ref: reference,
    freshness: historical ? "allow_stale" : "required",
  });
  const [revision, setRevision] = useState<KnowledgeRef>();
  const [editing, edit] = useState(false);
  const [proposingSkill, setProposingSkill] = useState(false);
  const [forget, setForget] = useState(false);
  const [effective, setEffective] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [coexist, setCoexist] = useState(false);
  const [draft, setDraft] = useState("");
  const [suppress, setSuppress] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "evidence" | "timeline">("overview");
  const [scope, setScope] = useState<KnowledgeReadItem["applicability"]["scope"]>({});
  const [latest, setLatest] = useState<Details>();
  const [conflict, setConflict] = useState(false);
  const id = useId();
  const loaded = details.error ? undefined : (latest ?? details.data);
  const changed = !!loaded && (loaded.trust.status === "candidate") !== reviewing;
  const value = changed ? undefined : loaded;
  const readOnly =
    historical || !!value?.historical || value?.trust.status === "superseded" || value?.freshness.state === "stale";
  const writable = mayWrite && !readOnly;
  const candidate = value?.trust.status === "candidate";
  const replacement = value?.evidence.find(
    ({ relation, ref }) => relation === "contradicts" && decodeKnowledgeRef(ref).kind === "memory",
  );
  const prior = useCapability<Details>("knowledge.read", replacement ? { ref: replacement.ref } : {}, {
    enabled: candidate && !!replacement,
  });
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") select(undefined);
  });

  async function write(capability: string, input: object) {
    if (!value || !writable || busy) return;
    setBusy(true);
    setError(null);
    setConflict(false);
    try {
      const output = await api.call<{ ref?: KnowledgeRef }>(
        capability,
        { ref: value.ref, expectedRevision: value.revision, ...input },
        { write: true },
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] }),
        qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.context.get"] }),
      ]);
      notice(
        capability === "memory.correct"
          ? "已保存更正。"
          : capability === "memory.core.remove"
            ? "已移出核心，记忆仍可检索。"
            : "action" in input && input.action === "reject"
              ? "候选已拒绝。"
              : "候选已接纳。",
      );
      select(output.ref);
    } catch (failure) {
      setError(message(failure));
      setConflict(failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT");
    } finally {
      setBusy(false);
    }
  }

  const beginEdit = () => {
    if (!value) return;
    setDraft(value.content ?? "");
    setScope(value.applicability.scope);
    edit(true);
  };
  const dismissEdit = () => {
    if (busy) return;
    edit(false);
    setConflict(false);
    setError(null);
  };
  const review = (resolution: "keep" | "replace" | undefined, modified = false) => {
    if (!value) return;
    void write("memory.review", {
      action: "accept",
      ...(resolution && { resolution }),
      ...(modified &&
        value.memoryType && {
          edit: {
            statement: draft,
            type: value.memoryType,
            scope,
            sourceRefs: value.sourceRefs,
            validFrom: value.time.validFrom,
            validTo: value.time.validTo,
          },
        }),
    });
  };
  const comparison =
    candidate && prior.data?.content && value?.content ? diff(prior.data.content, value.content) : undefined;

  return (
    <section
      className="notes-kn-detail"
      aria-label={candidate ? "候选详情" : "记忆详情"}
      tabIndex={-1}
      data-detail-focus
    >
      <header className="notes-kn-detail-head">
        {showClose && (
          <span className="notes-kn-detail-close">
            <IconButton label="关闭详情" icon={X} onClick={close} />
          </span>
        )}
        {value && !candidate && (
          <>
            <div className="notes-knowledge-memory-actions">
              <MemoryTypeBadge item={value} />
              <MemoryStateBadge item={value} />
              {readOnly && <Badge tone="warning">历史修订 · 只读</Badge>}
              {!readOnly && core && value.trust.status === "active" && <Badge tone="violet">核心</Badge>}
            </div>
            <h3 className="notes-knowledge-memory-text">{value.content ?? value.title}</h3>
            <p className="notes-kn-meta">
              <code>
                {value.id} · {value.revision}
              </code>
            </p>
            <div className="notes-knowledge-memory-actions">
              {writable && value.trust.status === "active" && (
                <>
                  <Button icon={Pencil} onClick={beginEdit}>
                    更正…
                  </Button>
                  <Button icon={Trash2} onClick={() => setForget(true)}>
                    遗忘…
                  </Button>
                </>
              )}
              {!readOnly && value.path && (
                <Button icon={ArrowUpRight} onClick={() => open(value.path!)}>
                  在编辑器中打开
                </Button>
              )}
              {core && writable && value.trust.status === "active" && (
                <Button variant="ghost" loading={busy} onClick={() => void write("memory.core.remove", {})}>
                  移出核心
                </Button>
              )}
              {writable &&
                value.trust.status === "active" &&
                value.memoryType === "experience" &&
                value.sourceRefs.length > 0 && (
                  <Button variant="ghost" onClick={() => setProposingSkill(true)}>
                    新建技能草案…
                  </Button>
                )}
            </div>
          </>
        )}
      </header>
      {!value ? (
        <div className="notes-kn-detail-body">
          <p role={details.error || changed ? "alert" : "status"}>
            {details.error ? message(details.error) : changed ? "审核状态已变化，请返回列表重新选择。" : "加载记忆…"}
          </p>
        </div>
      ) : candidate ? (
        <>
          <div className="notes-kn-detail-body notes-kn-stack">
            <section className="notes-kn-card">
              <h4>1. 来源原句</h4>
              {value.sourceRefs[0] ? (
                <MemoryEvidence
                  reference={value.sourceRefs[0]}
                  sourceInfo={sources.get(decodeKnowledgeRef(value.sourceRefs[0]).id)}
                  open={open}
                />
              ) : (
                <p className="notes-kn-meta">没有可读取的来源引用。</p>
              )}
              {value.evidenceStatus === "partial" && <Banner>部分来源不可读取，请逐条核对后裁决。</Banner>}
            </section>
            <section className="notes-kn-card">
              <h4>2. 候选内容</h4>
              <p className="notes-knowledge-memory-text">{value.content ?? value.title}</p>
              <div className="notes-knowledge-memory-actions">
                <MemoryTypeBadge item={value} />
                <MemoryStateBadge item={value} />
              </div>
            </section>
            <section className="notes-kn-card">
              <h4>3. 与现有记忆差异</h4>
              {replacement ? (
                <>
                  <Banner>与现有记忆冲突。接纳时选择更正旧版或保留争议。</Banner>
                  {prior.error && <p role="alert">{message(prior.error)}</p>}
                  {comparison !== undefined && (
                    <pre className="notes-knowledge-memory-text" aria-label="候选与既有内容的差异">
                      {comparison || "正文一致。"}
                    </pre>
                  )}
                </>
              ) : (
                <p className="notes-kn-meta">没有需要替换的现有记忆。</p>
              )}
            </section>
            {error && !editing && <Banner tone="danger">{error}</Banner>}
          </div>
          {writable && (
            <footer className="notes-kn-detail-footer">
              <Button
                variant="primary"
                icon={Check}
                loading={busy}
                onClick={() => review(replacement ? "replace" : undefined)}
              >
                {replacement ? "接纳并更正" : "接纳"}
              </Button>
              {replacement && (
                <Button disabled={busy} onClick={() => review("keep")}>
                  接纳并保留争议
                </Button>
              )}
              <Button icon={Pencil} disabled={busy} onClick={beginEdit}>
                修改后接纳…
              </Button>
              <Button
                disabled={busy}
                onClick={() => void write("memory.review", { action: "reject", suppressRepeat: suppress })}
              >
                拒绝
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => setForget(true)}>
                遗忘…
              </Button>
              <label className="notes-kn-switch-row">
                <input type="checkbox" checked={suppress} onChange={(event) => setSuppress(event.target.checked)} />{" "}
                阻止重复提案
              </label>
            </footer>
          )}
        </>
      ) : (
        <>
          <KnowledgeTabs<typeof tab>
            label="记忆详情分区"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "overview", label: "概览" },
              { id: "evidence", label: "证据", count: value.sourceRefs.length },
              { id: "timeline", label: "时间线" },
            ]}
          />
          <div
            className="notes-kn-detail-body notes-kn-stack"
            role="tabpanel"
            aria-label={{ overview: "概览", evidence: "证据", timeline: "时间线" }[tab]}
            tabIndex={0}
          >
            {error && !editing && <Banner tone="danger">{error}</Banner>}
            {tab === "overview" && (
              <>
                {value.trust.epistemic === "disputed" && <Banner>这条记忆存在争议。</Banner>}
                <dl className="notes-kn-facts">
                  <dt>有效时间</dt>
                  <dd>
                    {value.time.validFrom ? formatVaultInstant(value.time.validFrom, zone) : "未指定"} 至{" "}
                    {value.time.validTo ? formatVaultInstant(value.time.validTo, zone) : "未设结束"}
                  </dd>
                  <dt>获知时间</dt>
                  <dd>{formatVaultInstant(value.time.recordedAt, zone)}</dd>
                  <dt>独立证据</dt>
                  <dd>{value.rootEvidenceIds.length} 条</dd>
                  <dt>适用范围</dt>
                  <dd>{Object.values(value.applicability.scope).join(" · ") || "当前资料库"}</dd>
                  <dt>保存依据</dt>
                  <dd>
                    {value.trust.confirmed ? "所有者已确认" : "来源提供"}
                    {value.applicability.condition ? " · " + value.applicability.condition : ""}
                  </dd>
                  {value.path && (
                    <>
                      <dt>文件</dt>
                      <dd>
                        <code>{value.path}</code>
                      </dd>
                    </>
                  )}
                </dl>
              </>
            )}
            {tab === "evidence" && (
              <>
                {value.evidenceStatus === "partial" && <Banner>部分来源已失联或无权读取。</Banner>}
                {value.sourceRefs.length ? (
                  value.sourceRefs.map((ref) => (
                    <MemoryEvidence key={ref} reference={ref} historical={readOnly} open={open} memoryId={value.id} />
                  ))
                ) : (
                  <EmptyState icon={Quote} title="没有来源原句" />
                )}
              </>
            )}
            {tab === "timeline" && <MemoryTimeline reference={value.ref} select={setRevision} />}
          </div>
        </>
      )}
      <DialogPresence>
        {(presentation) =>
          writable &&
          editing &&
          value && (
            <FormDialog
              {...presentation}
              title={candidate ? "修改后接纳候选" : "更正记忆"}
              onClose={dismissEdit}
              error={error}
              onSubmit={(event) => {
                event.preventDefault();
                if (!candidate && effective && !zone) return;
                if (candidate) review(replacement ? (coexist ? "keep" : "replace") : undefined, true);
                else
                  void write("memory.correct", {
                    statement: draft,
                    reason: reason.trim(),
                    resolution: coexist ? "coexist" : "correct",
                    scope,
                    ...(effective && { validFrom: effective }),
                  });
              }}
              actions={(form) => (
                <>
                  <Button disabled={busy} onClick={dismissEdit}>
                    放弃草稿
                  </Button>
                  <Button
                    variant="primary"
                    form={form}
                    type="submit"
                    loading={busy}
                    disabled={conflict || !draft.trim() || (!candidate && (!reason.trim() || (!!effective && !zone)))}
                  >
                    {candidate ? "接纳修改稿" : "保存更正"}
                  </Button>
                </>
              )}
              main={
                <>
                  <Field label={candidate ? "候选编辑稿" : "更正草稿"} htmlFor={id + "-draft"}>
                    <textarea
                      className="hu-input"
                      id={id + "-draft"}
                      rows={5}
                      required
                      maxLength={8000}
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                    />
                  </Field>
                  {!candidate && (
                    <Field label="更正原因" htmlFor={id + "-reason"}>
                      <input
                        id={id + "-reason"}
                        className="hu-input"
                        required
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    </Field>
                  )}
                </>
              }
              aside={
                <>
                  {!candidate && <TimeQueryField label="更正当时有效" value={effective} set={setEffective} />}
                  <div className="notes-knowledge-fields">
                    {(Object.keys(scopeFields) as (keyof ScopeFields)[]).map((key) => (
                      <Field key={key} label={scopeFields[key]} htmlFor={id + key}>
                        <input
                          className="hu-input"
                          id={id + key}
                          value={scope[key] ?? ""}
                          onChange={(event) => {
                            const { [key]: _current, ...other } = scope;
                            setScope(event.target.value.trim() ? { ...other, [key]: event.target.value } : other);
                          }}
                        />
                      </Field>
                    ))}
                  </div>
                  {(!candidate || replacement) && (
                    <label className="notes-kn-switch-row">
                      <input type="checkbox" checked={coexist} onChange={(event) => setCoexist(event.target.checked)} />{" "}
                      {candidate ? "保留争议" : "保留原结论为并存版本"}
                    </label>
                  )}
                  <section className="notes-knowledge-memory-preview">
                    <h3>当前修订 {value.revision}</h3>
                    <p className="notes-knowledge-memory-text">{value.content ?? value.title}</p>
                    {effective && <p>新版本自 {formatVaultInstant(effective, zone)} 生效。</p>}
                    {prior.data?.content && candidate && (
                      <pre className="notes-knowledge-memory-text">
                        {diff(prior.data.content, draft) || "正文一致。"}
                      </pre>
                    )}
                    {conflict && (
                      <Button
                        onClick={() => {
                          const { id: memoryId, kind } = decodeKnowledgeRef(reference);
                          void api.call<Details>("knowledge.read", { ref: { id: memoryId, kind } }).then(
                            (current) => {
                              setLatest(current);
                              setConflict(false);
                              setError(null);
                            },
                            (failure) => setError(message(failure)),
                          );
                        }}
                      >
                        读取新版本并保留草稿
                      </Button>
                    )}
                  </section>
                </>
              }
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          revision && (
            <KnowledgeReference
              key={revision}
              presentation={presentation}
              reference={revision}
              historical
              close={() => setRevision(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          writable &&
          proposingSkill &&
          value && (
            <ProposeSkill
              presentation={presentation}
              reference={value.ref}
              close={() => setProposingSkill(false)}
              saved={skill}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          writable &&
          forget &&
          value && (
            <ForgetMemory
              presentation={presentation}
              item={value}
              sourceAction={sourceAction}
              close={() => setForget(false)}
              forgotten={(id) => {
                void qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
                void qc.invalidateQueries({ queryKey: [api.vaultId, "memory.cleanup.list"] });
                void qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.context.get"] });
                forgotten(id);
              }}
            />
          )
        }
      </DialogPresence>
    </section>
  );
}

function diff(from: string, to: string) {
  try {
    return buildDiffRows(from, to)
      .unified.filter((line) => line.kind !== "same")
      .map((line) => (line.kind === "add" ? "+ " : "− ") + line.text)
      .join("\n");
  } catch (error) {
    return message(error);
  }
}

function MemoryEvidence({
  reference,
  open,
  memoryId,
  sourceInfo,
  historical = false,
}: {
  reference: KnowledgeRef;
  historical?: boolean;
  open(path: string, locate?: string): void;
  memoryId?: string;
  sourceInfo?: Source | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const [cursor, setCursor] = useState<string>();
  const source = useCapability<Details>("knowledge.read", {
    ref: reference,
    freshness: historical ? "allow_stale" : "required",
    budget: { maxBytes: 6000 },
  });
  const item = source.error ? undefined : source.data;
  const current = !historical && !item?.historical && item?.freshness.state === "current";
  const locate = current && !!memoryId && !!item?.path;
  const passages = useCapability<Result>(
    "knowledge.search",
    { view: "memory", query: "*", sourcePath: item?.path, limit: 20, ...(cursor && { cursor }) },
    { enabled: locate },
  );
  const match =
    locate && !passages.error
      ? passages.data?.hits.find((hit) => hit.id === memoryId && hit.trust.status === "active" && !hit.historical)
      : undefined;
  const passage = match?.sourcePassages?.find(({ state }) => state === "located");
  const quote = passage?.state === "located" ? passage.passage.exact : item?.content;
  return (
    <div className="notes-kn-card">
      {source.error ? (
        <Banner>{message(source.error)}</Banner>
      ) : !item ? (
        <p role="status">正在读取来源…</p>
      ) : (
        <>
          <div className="notes-knowledge-memory-actions">
            <Badge tone="blue">
              {item.corpus === "raw"
                ? "原文"
                : item.contentKind === "evidence"
                  ? "证据"
                  : item.corpus === "wiki"
                    ? "Wiki"
                    : "记忆"}
            </Badge>
            {describeSource(sourceInfo, item.path ?? item.title)}
          </div>
          {sourceInfo?.locator.kind === "session" && (
            <p className="notes-kn-meta">会话 {sourceInfo.locator.session.sessionId} · 第三方资料</p>
          )}
          <p className="notes-kn-meta">
            <code>{item.revision}</code> · {formatVaultInstant(item.time.recordedAt, zone)}
          </p>
          {quote ? (
            <blockquote className="notes-kn-quote notes-knowledge-memory-text">{quote}</blockquote>
          ) : (
            <p>默认读取上限内无原句。</p>
          )}
          {item.freshness.state === "stale" && <Badge tone="warning">历史原文</Badge>}
          {locate && passages.error && <p role="alert">{message(passages.error)}</p>}
          {locate && !match && !passages.error && passages.data?.nextCursor && (
            <Button onClick={() => setCursor(passages.data?.nextCursor)}>继续查找选区</Button>
          )}
          {locate && cursor && !match && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
          {item.path && current && (
            <Button
              icon={ArrowUpRight}
              onClick={() => open(item.path!, passage?.state === "located" ? passage.passage.exact : undefined)}
            >
              {passage?.state === "located" ? "在来源笔记中定位" : "打开来源文件"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

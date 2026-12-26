import { reviewQuery } from "./pending-memories.js";
import {
  decodeKnowledgeRef,
  type KnowledgeCapabilityOutput,
  type KnowledgeReadItem,
  type KnowledgeRef,
} from "@huhu/contracts";
import {
  DialogPresence,
  useCrossfadePaneActive,
  ActionMenu,
  Badge,
  CrossfadeSwitch,
  Banner,
  Button,
  ChoiceSwitch,
  EmptyState,
  Field,
  IconButton,
  SearchBox,
  Select,
} from "@huhu/ui";
import { DataTable, type DataTableColumn } from "@huhu/ui/data-table";
import { MasterDetailPane, type MasterDetailLayout } from "@huhu/ui/master-detail";
import { useCapability, useEngine, useEngineEvents } from "@huhu/workbench";
import { Brain, Check, Clock3, Cpu, Database, Filter, Layers, MoreHorizontal, Plus, Search, Zap } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useMemoryFilter } from "./use-memory-filter.js";
import { ForgottenMemory, TimeQueryField } from "./KnowledgeLifecycle.js";
import { KnowledgeSkillsPanel } from "./KnowledgeSkills.js";
import { KnowledgeCore, KnowledgeSearch } from "./KnowledgeSearch.js";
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
import { BatchReview } from "./KnowledgeMemoryTableReview.js";
import { MemoryDetails } from "./KnowledgeMemoryDetails.js";
import {
  type Result,
  type SourceList,
  type Source,
  message,
  sourceFor,
  describeSource,
  type ScopeFields,
  scopeFields,
} from "./knowledge-memory-view-model.js";
export { RememberMemory, type RememberDraft } from "./RememberMemory.js";

type Hit = Result["hits"][number];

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

const emptyScope = { projectId: "", userId: "", agentId: "", teamId: "" };

export function KnowledgeMemoryPanel({
  writable,
  pendingCount,
  active = true,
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
  active?: boolean;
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
  const paneActive = useCrossfadePaneActive();
  const visible = active && paneActive;
  const id = useId();
  const [{ page, visited }, setNavigation] = useState<{ page: MemoryPage; visited: ReadonlySet<MemoryPage> }>(() => {
    const initial = searchRequest ? "search" : "list";
    return { page: initial, visited: new Set([initial]) };
  });
  const setPage = useCallback(
    (next: MemoryPage) =>
      setNavigation((current) =>
        current.page === next
          ? current
          : { page: next, visited: current.visited.has(next) ? current.visited : new Set([...current.visited, next]) },
      ),
    [],
  );
  const [more, setMore] = useState(false);
  const [moreAnchor, setMoreAnchor] = useState<HTMLButtonElement | null>(null);
  const [showForgotten, setShowForgotten] = useState(false);
  const skillDrafts = useCapability<KnowledgeCapabilityOutput<"memory.skills.list">>(
    "memory.skills.list",
    {
      limit: 20,
    },
    { enabled: visible },
  );
  const skillCount = skillDrafts.error
    ? 0
    : (skillDrafts.data?.skills.filter(({ state, reason }) => state === "draft" || reason === "unapproved-edit")
        .length ?? 0);
  const cleanup = useCapability<KnowledgeCapabilityOutput<"memory.cleanup.list">>(
    "memory.cleanup.list",
    {},
    { enabled: visible && writable },
  );
  const snapshot = useCapability<KnowledgeCapabilityOutput<"knowledge.context.get">>(
    "knowledge.context.get",
    {},
    { enabled: visible && page === "list" },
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
  }, [searchRequest, select, setPage]);
  const [kind, setKind] = useState("");
  const [machine, setMachine] = useState("");
  const [provider, setProvider] = useState("");
  const canReview = reviewGranted && writable && engine.endpoint.host.kind === "desktop";
  const reviewing = canReview && page === "review";
  const activeQuery = !visible ? null : page === "list" && !showForgotten ? "list" : reviewing ? "review" : null;
  const { query, setQuery, term, pending } = useMemoryFilter(activeQuery);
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
  const changeCursor = (next?: string) => {
    setCursor(next);
    select(undefined);
    setBatch(undefined);
    setReviewSelection(new Set());
  };
  const sourceRead = useRef<AbortController | null>(null);
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    sourceRead.current?.abort();
    setMachine("");
    setProvider("");
    changeCursor();
    setReviewSources([]);
    setNotice("");
    if (reviewing) setPage("list");
  });
  useEffect(() => {
    if (page !== "review" || canReview) return;
    sourceRead.current?.abort();
    setMachine("");
    setProvider("");
    setReviewSelection(new Set());
    setPage("list");
    setCursor(undefined);
    setBatch(undefined);
    select(undefined);
  }, [page, canReview, select, setPage]);
  const [reviewSources, setReviewSources] = useState<readonly Source[]>([]);
  const [sourceError, setSourceError] = useState(false);
  const [sourceRequest, retrySources] = useState(0);
  useEffect(() => {
    setSourceError(false);
    if (!reviewing || !visible) {
      setReviewSources([]);
      return;
    }
    const controller = new AbortController();
    sourceRead.current = controller;
    const { signal } = controller;
    const collected: Source[] = [];
    void (async () => {
      const cursors = new Set<string>();
      let next: string | undefined;
      while (!signal.aborted) {
        const chunk = await engine.call<SourceList>(
          "knowledge.sources.list",
          {
            limit: 20,
            ...(next && { cursor: next }),
          },
          { signal },
        );
        if (signal.aborted) return;
        collected.push(...chunk.sources);
        if (!chunk.nextCursor) break;
        if (cursors.has(chunk.nextCursor)) throw new Error("来源分页没有进展");
        cursors.add(chunk.nextCursor);
        next = chunk.nextCursor;
      }
      if (!signal.aborted) setReviewSources(collected);
    })().catch(() => {
      if (!signal.aborted) {
        setReviewSources([]);
        setSourceError(true);
      }
    });
    return () => {
      controller.abort();
      if (sourceRead.current === controller) sourceRead.current = null;
    };
  }, [engine, reviewing, sourceRequest, visible]);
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
    query: term,
    ...(!reviewing && {
      ...(Object.keys(scope).length > 0 && { scope }),
      ...(validAt && { validAt }),
      ...(knownAt && { knownAt }),
    }),
    ...(cursor && { cursor }),
  };
  const results = useCapability<Result>("knowledge.search", input, {
    enabled: !!activeQuery && !pending,
  });
  // A disabled observer may retain the prior query's data and next cursor.
  // Hide both until this active page/input has actually settled.
  const currentData = activeQuery && !pending ? results.data : undefined;
  const currentError = activeQuery && !pending ? results.error : null;
  const busy = pending || results.isFetching;
  const rows = currentError || busy ? [] : (currentData?.hits ?? []);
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
  const canLoad = !currentError && (busy || Boolean(shown.length));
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
                                    type="search"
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
                                {currentError && <Banner tone="danger">{message(currentError)}</Banner>}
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
                                    loading={busy}
                                  />
                                ) : (
                                  !currentError && (
                                    <div className="notes-kn-empty">
                                      <EmptyState
                                        icon={Brain}
                                        title={
                                          currentData?.nextCursor
                                            ? "本页没有匹配项，请查看下一页"
                                            : cursor
                                              ? "本页没有匹配项"
                                              : reviewing && currentData?.budget.budgetExceeded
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
                                {!currentError && currentData?.budget.budgetExceeded && (
                                  <p className="notes-kn-meta" role="status">
                                    已达到默认读取上限，请缩小搜索范围。
                                  </p>
                                )}
                                {(currentData?.nextCursor || cursor) && (
                                  <div className="notes-kn-toolbar">
                                    {cursor && <Button onClick={() => changeCursor()}>返回第一页</Button>}
                                    {!currentError && currentData?.nextCursor && (
                                      <Button onClick={() => changeCursor(currentData?.nextCursor)}>下一页</Button>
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

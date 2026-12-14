import { DOMAIN_AUTOMATION_ACTIONS, type ActionDescriptor, type PluginStatus, type PlanListPageSchema, type PlanMutationResultSchema, type PlanOperation } from "@huhu/contracts";
import { ActionMenu, AnchoredPopover, Badge, Button, CrossfadeSwitch, DataTable, Dialog, DisclosureSummary, Field, IconButton, MasterDetailPane, SearchBox, Select, controlMotion, useRetainedValue, useWorkbenchFeedback } from "@huhu/ui";
import {
  AutomationPlanFields,
  useAutomationPlanTargetName,
  useWorkbenchTimeZone,
  createPlanIntentId,
  readAutomationPlanLink,
  requestAutomationSource,
  requestOpenAgentSession,
  requestOpenTask,
  useCapability,
  useEngine,
  useModuleIcons,
  useSettingsPages,
  useQueryClient,
  usePlanSubmission,
  writeAutomationPlanLink,
  type AutomationPlanDetail,
  type ModuleProps,
} from "@huhu/workbench";
import { useEffect, useId, useRef, useState } from "react";
import { ListFilter, MoreHorizontal, Plus } from "lucide-react";
import { z } from "zod";
import { isConsolidation, KnowledgeReceipt } from "./KnowledgeReceipt.js";
import { PlanBatch } from "./PlanBatch.js";
import { AutomaticRunControl } from "./AutomaticRunControl.js";
import { NewPlanDialog } from "./NewPlanDialog.js";
import { blockedLabel } from "./plan-presentation.js";
import { formatMoment } from "../shared/schedule-summary.js";
import { planSourceName } from "../shared/plan-directory.js";
import { occurrenceStateLabel } from "./OccurrenceDetail.js";
import { TerminalPlanApproval } from "./TerminalApproval.js";

type Page = z.infer<typeof PlanListPageSchema>;
type Filters = { managementKind: string; actionId: string; sourcePlugin: string; state: string; query: string };
type Operation = Exclude<PlanOperation, "update">;
type OperationRequest = { id: string; revision: string; operation: Operation };
type Row = Page["plans"][number];
const empty: Filters = { managementKind: "", actionId: "", sourcePlugin: "", state: "", query: "" };
const stateLabel = { scheduled: "已安排", paused: "已暂停", blocked: "受阻", finished: "已结束", retired: "已移除" };
const operationSuccess = { pause: "计划已暂停", resume: "计划已启用", delete: "计划已删除", restoreDefaults: "已恢复计划默认值", runNow: "已受理运行请求" };
const operationLabel = { pause: "暂停", resume: "恢复", delete: "删除计划", restoreDefaults: "还原默认值", runNow: "立即运行" };
const navigation = new WeakMap<ReturnType<typeof useEngine>, { filter: Filters; cursors: string[]; order: string }>();

export function sortPlanPage(rows: Row[], order: string) {
  if (order === "default") return rows;
  const byTitle = (a: Row, b: Row) => a.title.localeCompare(b.title, "zh-CN", { numeric: true });
  return [...rows].sort((a, b) => {
    if (order === "next") {
      const next = (row: Row) => (row.nextAt ? Date.parse(row.nextAt) : Infinity);
      return next(a) - next(b) || byTitle(a, b);
    }
    if (order === "recent") {
      const last = (row: Row) => (row.lastOccurrence ? Date.parse(row.lastOccurrence.at) : -Infinity);
      return last(b) - last(a) || byTitle(a, b);
    }
    return byTitle(a, b);
  });
}
export function PlanDirectory({
  active,
  selection,
  onNavigate,
  onOpenRuns,
  requestedPlan,
  onPlanRequestHandled,
  registerLeaveGuard,
  beforeLeave,
}: {
  beforeLeave?(): Promise<boolean>;
  active: boolean;
  selection?: { id: string | null; set(value: string | null): void };
  onNavigate: ModuleProps["onNavigate"];
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
  onOpenRuns(id: string): void;
  requestedPlan: { id: string | null } | null;
  onPlanRequestHandled?(): void;
}) {
  const engine = useEngine();
  const { zone } = useWorkbenchTimeZone();
  const [filter, setFilter] = useState(navigation.get(engine)?.filter ?? empty);
  const [cursors, setCursors] = useState<string[]>(navigation.get(engine)?.cursors ?? []);
  const [order, setOrder] = useState(navigation.get(engine)?.order ?? "default");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Row[]>([]);
  const automatic = useCapability<{ paused: boolean }>("automations.plans.automationState", {}, { enabled: active });
  const paused = !automatic.error && automatic.data?.paused === true;
  const [localId, setLocalId] = useState(() => readAutomationPlanLink(engine.vaultId));
  const id = selection ? selection.id : localId;
  const setId = selection?.set ?? setLocalId;
  const [creating, setCreating] = useState<"open" | "closing" | null>(null);
  const [filterOpen, setFilterOpen] = useState<"open" | "closing" | null>(null);
  const [operation, setOperation] = useState<OperationRequest | null>(null);
  const [paneLayout, setPaneLayout] = useState<"split" | "stack">("split");
  const feedback = useWorkbenchFeedback(`automations:${engine.vaultId}`);
  const clearOperation = () => setOperation(null);
  const filterLabels = useId();
  const [filterAnchor, setFilterAnchor] = useState<HTMLButtonElement | null>(null);
  const fallback = useRef<HTMLInputElement>(null);
  const vault = useCapability<{ readOnly: boolean; name: string }>("vault.info");
  const plugins = useCapability<PluginStatus[]>("plugins.list", {}, { enabled: active });
  function sourceTitle(plugin: string) {
    const name = planSourceName(plugin);
    return name !== plugin ? name : (plugins.data?.find((item) => item.id === plugin)?.title ?? "来源模块");
  }
  const catalog = useCapability<{ actions: ActionDescriptor[] }>("automations.plans.actions", {}, { enabled: active });
  const list = useCapability<Page>("automations.plans.list", { limit: 20, ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)), ...(cursors.length > 0 && { cursor: cursors.at(-1) }) }, { enabled: active });
  const rows = sortPlanPage(list.error ? [] : (list.data?.plans ?? []), order);
  const detail = useCapability<AutomationPlanDetail | null>("automations.plans.read", { planId: id }, { enabled: active && !!id });
  const targetName = useAutomationPlanTargetName(active ? detail.data : null);
  const actions = catalog.data?.actions ?? [];
  const writable = !vault.error && vault.data?.readOnly === false;
  const canCreate = writable && actions.some((a) => a.userCreationAllowed);
  const modules = useModuleIcons();
  const [sourceError, setSourceError] = useState("");
  const settingsPages = useSettingsPages();
  const hasSource = (plugin: string) => !!modules[plugin] || (plugin === "versioning" && settingsPages.some((p) => p.id === plugin));
  function select(value: string | null) {
    setId(value);
    writeAutomationPlanLink(engine.vaultId, value);
  }
  useEffect(() => {
    if (!active || !requestedPlan) return;
    if (requestedPlan.id) {
      setId(requestedPlan.id);
      writeAutomationPlanLink(engine.vaultId, requestedPlan.id);
    } else setCreating("open");
    onPlanRequestHandled?.();
  }, [active, requestedPlan, onPlanRequestHandled, engine.vaultId]);
  const change = async (values: Partial<Filters>) => {
    if (beforeLeave && !(await beforeLeave())) return false;
    setFilter((current) => ({ ...current, ...values }));
    setCursors([]);
    setSelected([]);
    select(null);
    return true;
  };
  const selectPlan = async (value: string) => {
    if (beforeLeave && !(await beforeLeave())) return false;
    select(value);
    return true;
  };
  const reload = async () => {
    await Promise.all([list.refetch(), detail.refetch()]);
  };
  async function openSource(plan: AutomationPlanDetail) {
    const { plugin, object } = plan.source;
    setSourceError("");
    navigation.set(engine, { filter, cursors, order });
    if (plugin === "homecli" && object.kind === "homecli-observation" && !object.id.startsWith("[")) {
      try {
        const sessions = await engine.call<{ id: string; spaceId: string }[]>("homecli.sessions.list", {});
        const session = sessions.find((s) => s.id === object.id);
        if (!session) {
          setSourceError("原会话已不可用。");
          return;
        }
        requestOpenAgentSession({ vaultId: engine.vaultId, spaceId: session.spaceId, sessionId: session.id });
        onNavigate?.("homecli");
      } catch (e) {
        setSourceError(e instanceof Error ? e.message : "无法读取原会话。");
      }
      return;
    }
    if (plugin === "tasks" && object.kind === "task") requestOpenTask(object.id);
    else requestAutomationSource(engine.vaultId, plan);
    if (plugin === "versioning") onNavigate?.("settings", "versioning");
    else if (plugin === "ledger") onNavigate?.("ledger", "recurring");
    else onNavigate?.(plugin === "kernel" ? "home" : plugin);
  }
  return (
    <section className="automations-plan-directory" data-testid="plan-directory">
      <header className="automations-plan-heading" data-control-toolbar>
        <h1>计划</h1>
        {canCreate && (
          <Button variant="primary" icon={Plus} onClick={() => setCreating("open")}>
            新建计划
          </Button>
        )}
      </header>
      <div className="automations-plan-filters" data-control-toolbar>
        <SearchBox inputRef={fallback} label="搜索计划" placeholder="搜索计划" maxLength={256} value={filter.query} onChange={(query) => void change({ query })} />
        <IconButton ref={setFilterAnchor} icon={ListFilter} label="筛选计划" aria-haspopup="dialog" aria-expanded={filterOpen === "open"} onClick={() => setFilterOpen("open")} />
        <Select aria-label="本页计划排序" value={order} onChange={(event) => setOrder(event.currentTarget.value)}>
          <option value="default">默认排序</option>
          <option value="title">本页按名称</option>
          <option value="next">本页下次时间优先</option>
          <option value="recent">本页最近触发优先</option>
        </Select>
        {writable && (
          <Button
            variant="ghost"
            aria-pressed={selecting}
            onClick={() => {
              setSelected([]);
              setSelecting(!selecting);
            }}
          >
            {selecting ? "退出批量" : "批量操作"}
          </Button>
        )}
        <AutomaticRunControl compact />
      </div>
      {filterOpen && (
        <PlanFilterDialog
          initial={filter}
          actions={actions}
          sources={list.data?.plans.map((plan) => plan.source.plugin) ?? []}
          labelId={filterLabels}
          anchor={filterAnchor}
          open={filterOpen === "open"}
          close={() => setFilterOpen("closing")}
          closed={() => setFilterOpen(null)}
          apply={change}
        />
      )}
      {catalog.error && (
        <p role="alert">
          {catalog.error.message} <Button onClick={() => void catalog.refetch()}>重读动作目录</Button>
        </p>
      )}
      <div className="automations-plan-columns" data-has-detail={id || undefined}>
        {sourceError && <p role="alert">{sourceError}</p>}
        <MasterDetailPane
          breakpoint={820}
          masterWidth="min(65%, calc(100% - 20rem))"
          containerSelector=".automations-center-host"
          open={!!id}
          onLayoutChange={setPaneLayout}
          onBack={async () => {
            if (!beforeLeave || (await beforeLeave())) select(null);
          }}
          backLabel="计划目录"
          resolveReturnFocus={() => fallback.current}
          testId="plan-pane"
          master={
            <section aria-label="计划目录" className="automations-plan-list-panel">
              {selecting && writable && selected.length > 0 && (
                <div className="automations-plan-filters" data-control-toolbar="">
                  <span role="status">已选择 {selected.length} 项</span>
                  <PlanBatch rows={selected} clear={() => setSelected([])} beforeLeave={beforeLeave} />
                </div>
              )}
              <DataTable
                label="计划列表"
                rows={rows}
                {...(selecting &&
                  writable && {
                    selection: {
                      keys: new Set(selected.map((row) => row.planId)),
                      onChange: (keys: ReadonlySet<string>) => setSelected(rows.filter((row) => keys.has(row.planId))),
                    },
                  })}
                rowKey={(p) => p.planId}
                rowAttrs={(p) => ({ "data-plan-id": p.planId })}
                selectedKey={id}
                loading={list.isPending}
                empty={
                  list.error ? (
                    <p role="alert">
                      {list.error.message} <Button onClick={() => void list.refetch()}>重新读取</Button>
                    </p>
                  ) : Object.values(filter).some(Boolean) ? (
                    "没有匹配的计划"
                  ) : (
                    "尚无计划"
                  )
                }
                columns={[
                  {
                    id: "title",
                    header: "计划",

                    cell: (p) => {
                      const vaultName = p.target.kind === "vault" ? vault.data?.name : undefined;
                      const rowTarget = p.planId === detail.data?.planId ? targetName : vaultName;
                      const title = rowTarget && rowTarget !== p.title ? `${p.title} · ${rowTarget}` : p.title;
                      return (
                        <>
                          <Button variant="ghost" layout="item" data-testid="rule-row" aria-label={`打开计划 ${title}`} onClick={() => void selectPlan(p.planId)}>
                            {title}
                          </Button>
                          <small className="automations-directory-source">
                            {sourceTitle(p.source.plugin)} · {p.managementKind === "builtin" ? "内置计划" : "用户计划"}
                          </small>
                        </>
                      );
                    },
                  },
                  {
                    id: "schedule",
                    header: "触发方式与下次时间",
                    cell: (p) => {
                      const next = p.nextAt && formatMoment(p.nextAt, zone);
                      const once = next && p.scheduleSummary === `一次性 · ${next}`;
                      return (
                        <div className="automations-directory-schedule">
                          <span>{once ? "一次性" : p.scheduleSummary}</span>
                          {p.nextAt && (
                            <time dateTime={p.nextAt}>
                              {paused ? "原排期 " : isConsolidation(p) ? "下次检查 " : ""}
                              {next}
                            </time>
                          )}
                        </div>
                      );
                    },
                  },
                  {
                    id: "state",
                    header: "状态与最近结果",
                    cell: (p) => (
                      <>
                        <span className={controlMotion.fadeIn} key={p.state + String(paused)}>
                          <Badge tone={p.state === "scheduled" && !paused ? "success" : p.state === "blocked" ? "warning" : "neutral"}>{paused && p.state === "scheduled" ? "全局暂停" : stateLabel[p.state]}</Badge>
                        </span>
                        <span>
                          {" "}
                          ·{" "}
                          {p.lastOccurrence ? (
                            isConsolidation(p) && active ? (
                              <KnowledgeReceipt compact planId={p.planId} occurrenceId={p.lastOccurrence.occurrenceId} state={p.lastOccurrence.state} />
                            ) : (
                              occurrenceStateLabel[p.lastOccurrence.state]
                            )
                          ) : (
                            "尚未运行"
                          )}
                        </span>
                      </>
                    ),
                  },
                ]}
                rowActionsWidth={52}
                rowActions={(row) => (
                  <PlanRowActions
                    row={row}
                    writable={writable}
                    openPlan={() => void selectPlan(row.planId)}
                    openHistory={async () => {
                      if (await selectPlan(row.planId)) onOpenRuns(row.planId);
                    }}
                    operate={async (request) => {
                      if (await selectPlan(row.planId)) setOperation(request);
                    }}
                  />
                )}
              />
              {(cursors.length > 0 || list.data?.nextCursor) && (
                <nav className="automations-pagination" data-control-toolbar aria-label="计划分页">
                  <span role="status">
                    第 {cursors.length + 1} 页 · 显示 {list.data?.plans.length ?? 0} 条
                  </span>
                  <Button
                    disabled={!cursors.length}
                    onClick={() => {
                      setSelected([]);
                      setCursors(cursors.slice(0, -1));
                    }}
                  >
                    上一页
                  </Button>
                  <Button
                    disabled={!list.data?.nextCursor}
                    onClick={() => {
                      if (list.data?.nextCursor) {
                        setSelected([]);
                        setCursors([...cursors, list.data.nextCursor]);
                      }
                    }}
                  >
                    下一页
                  </Button>
                </nav>
              )}
            </section>
          }
          detail={
            <CrossfadeSwitch
              className="automations-inspector-switch"
              activeKey={id}
              mode={paneLayout === "split" ? "peer" : "instant"}
              panes={
                id
                  ? [
                      {
                        key: id,
                        node: (
                          <section className="automations-plan-inspector" data-testid="rule-detail">
                            {detail.error ? (
                              <p role="alert">
                                {detail.error.message}
                                <Button onClick={() => void detail.refetch()}>重新读取</Button>
                              </p>
                            ) : detail.data?.planId === id ? (
                              <Inspector
                                registerLeaveGuard={registerLeaveGuard}
                                key={id}
                                plan={detail.data}
                                active={active}
                                paused={paused}
                                close={
                                  paneLayout === "split"
                                    ? async () => {
                                        if (beforeLeave && !(await beforeLeave())) return;
                                        select(null);
                                        fallback.current?.focus({ preventScroll: true });
                                      }
                                    : undefined
                                }
                                sourceName={sourceTitle(detail.data.source.plugin)}
                                targetName={targetName}
                                writable={writable}
                                feedback={feedback}
                                request={operation?.id === id ? operation : null}
                                handled={clearOperation}
                                reload={reload}
                                history={async () => {
                                  if (!beforeLeave || (await beforeLeave())) onOpenRuns(id);
                                }}
                                source={onNavigate && hasSource(detail.data.source.plugin) ? () => openSource(detail.data!) : undefined}
                              />
                            ) : (
                              <p role="status">{detail.isPending ? "正在读取计划…" : "原计划已移除或不可访问。"}</p>
                            )}
                          </section>
                        ),
                      },
                    ]
                  : []
              }
            />
          }
        />
      </div>
      {creating && (
        <NewPlanDialog
          registerLeaveGuard={registerLeaveGuard}
          actions={actions}
          open={creating === "open"}
          close={() => setCreating("closing")}
          onClosed={() => setCreating(null)}
          saved={(p) => {
            setCreating("closing");
            if (active) select(p);
            feedback("计划已创建");
            void list.refetch();
          }}
        />
      )}
    </section>
  );
}

function PlanFilterDialog({
  initial,
  actions,
  sources,
  labelId,
  anchor,
  open,
  close,
  closed,
  apply,
}: {
  initial: Filters;
  actions: readonly ActionDescriptor[];
  sources: string[];
  labelId: string;
  anchor: HTMLElement | null;
  open: boolean;
  close(): void;
  closed(): void;
  apply(values: Partial<Filters>): Promise<boolean>;
}) {
  const [draft, setDraft] = useState(initial);
  const fields = [
    {
      key: "managementKind",
      label: "管理方式",
      entries: [
        ["builtin", "内置"],
        ["user", "用户创建"],
      ],
    },
    { key: "sourcePlugin", label: "来源", entries: [...new Set([...actions.map(({ pluginId }) => pluginId), ...sources, initial.sourcePlugin].filter(Boolean))].map((id) => [id, planSourceName(id)]) },
    { key: "actionId", label: "动作", entries: actions.map(({ actionId, title }) => [actionId, title]) },
    { key: "state", label: "状态", entries: Object.entries(stateLabel) },
  ] as const;
  const applyDraft = async (values: Filters) => {
    const { query: _query, ...filters } = values;
    if (open && (await apply(filters))) close();
  };
  return (
    <AnchoredPopover anchor={anchor} open={open} onOpenChange={(next) => !next && close()} onClosed={closed} align="end" autoFocus role="dialog" aria-label="筛选计划" variant="panel">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void applyDraft(draft);
        }}
      >
        <div className="hu-form-body">
          {fields.map(({ key, label, entries }) => (
            <Field key={key} label={label} htmlFor={labelId + key}>
              <Select id={labelId + key} value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.currentTarget.value })}>
                <option value="">全部</option>
                {entries.map(([id, name]) => (
                  <option value={id} key={id}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
        <div className="automations-filter-actions" data-control-toolbar>
          <Button variant="ghost" onClick={() => void applyDraft(empty)}>
            清除筛选
          </Button>
          <Button type="submit" variant="primary">
            应用筛选
          </Button>
        </div>
      </form>
    </AnchoredPopover>
  );
}

function PlanRowActions({ row, writable, openPlan, openHistory, operate }: { row: Row; writable: boolean; openPlan(): void; openHistory(): void; operate(request: OperationRequest): void }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const query = useCapability<AutomationPlanDetail | null>("automations.plans.read", { planId: row.planId }, { enabled: open && writable });
  const label = `更多操作 ${row.title}`;
  const plan = query.data;
  const operations = writable && !query.error && plan?.planId === row.planId && plan.revision === row.revision ? plan.policy.allowedOperations.filter((op) => op !== "update") : [];
  return (
    <>
      <IconButton ref={setAnchor} icon={MoreHorizontal} label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((current) => !current)} />
      <ActionMenu
        open={open}
        anchor={anchor}
        align="end"
        label={label}
        onOpenChange={setOpen}
        items={[
          { id: "open", label: "打开计划", run: openPlan },
          { id: "history", label: "查看触发记录", run: openHistory },
          ...operations.map((operation) => ({ id: operation, label: operationLabel[operation], run: () => operate({ id: row.planId, revision: row.revision, operation }) })),
        ]}
      />
    </>
  );
}

function Inspector({
  plan,
  active,
  paused,
  close,
  writable,
  reload,
  source,
  sourceName,
  targetName,
  history,
  registerLeaveGuard,
  feedback,
  request,
  handled,
}: {
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
  plan: AutomationPlanDetail;
  active: boolean;
  paused: boolean;
  close: (() => void) | undefined;
  writable: boolean;
  reload(): Promise<unknown>;
  source: (() => void) | undefined;
  sourceName: string;
  targetName: string;
  history(): void;
  feedback: ReturnType<typeof useWorkbenchFeedback>;
  request: OperationRequest | null;
  handled(): void;
}) {
  const write = usePlanSubmission("operate:" + plan.planId);
  const engine = useEngine();
  const cache = useQueryClient();
  const [confirm, setConfirm] = useState<OperationRequest | null>(null);
  const displayed = useRetainedValue(confirm);
  const [admitted, setAdmitted] = useState<string>();
  const cancel = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (active) heading.current?.focus({ preventScroll: true });
  }, [plan.planId, active]);
  useEffect(() => {
    if (!request) return;
    if (writable && request.revision === plan.revision && plan.policy.allowedOperations.includes(request.operation) && !write.original) setConfirm(request);
    else feedback("计划已变化，请重新核对后操作", "error");
    handled();
  }, [request, plan.revision, plan.policy.allowedOperations, writable, write.original, feedback, handled]);

  async function submit(input: OperationRequest) {
    const result = await write.submit("automations.plans." + input.operation, { planId: input.id, expectedRevision: input.revision });
    if (!result) return;
    if (result.outcome === "not-accepted") {
      feedback("计划操作未完成", "error");
      return;
    }
    if (result.outcome === "admitted") {
      const { occurrence } = result;
      if (input.operation !== "runNow" || occurrence.plan.planId !== input.id || occurrence.plan.revision !== input.revision) {
        feedback("受理记录与当前计划不符，请核对触发记录", "error");
        return;
      }
      setConfirm(null);
      setAdmitted(occurrence.occurrenceId);
      feedback(operationSuccess.runNow, "info");
      await reload();
      return;
    }
    if (result.plan.planId !== input.id || input.operation === "runNow" || (input.operation === "pause" && result.plan.intent !== "paused") || (input.operation === "resume" && result.plan.intent !== "enabled")) {
      feedback("回执与请求不符，请重新读取计划", "error");
      return;
    }
    setConfirm(null);
    const message = operationSuccess[input.operation];
    if (result.outcome === "completed" && (input.operation === "pause" || input.operation === "resume")) {
      const next = input.operation === "pause" ? "resume" : "pause";
      const receipt = result.plan;
      const intentId = createPlanIntentId();
      let used = false;
      feedback(message, "success", {
        duration: 5000,
        action: { label: "撤销", onClick: () => void undo() },
      });
      async function undo() {
        if (used) return;
        used = true;
        try {
          const inverse = await engine.call<z.infer<typeof PlanMutationResultSchema>>(
            "automations.plans." + next,
            {
              planId: receipt.planId,
              expectedRevision: receipt.revision,
              intentId,
            },
            { write: true, idempotencyKey: intentId },
          );
          if (inverse.outcome === "completed" && inverse.plan.planId === receipt.planId && inverse.plan.intent === (next === "pause" ? "paused" : "enabled")) feedback("已撤销，" + operationSuccess[next]);
          else feedback("撤销未完成，请重新查看计划", "error");
        } catch {
          feedback("无法确认撤销结果，请重新查看计划", "error");
        } finally {
          await cache.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && ["automations.plans.read", "automations.plans.list"].includes(String(queryKey[1])) });
        }
      }
    } else {
      feedback(message);
    }
    await reload();
  }

  const operation = displayed?.operation;
  const changed = !!confirm && !write.original && (confirm.revision !== plan.revision || !plan.policy.allowedOperations.includes(confirm.operation));
  const consolidation = isConsolidation(plan);
  const { zone } = useWorkbenchTimeZone();
  const nextTime = plan.nextAt && formatMoment(plan.nextAt, zone);
  return (
    <>
      <header className="automations-inspector-heading" data-control-toolbar>
        <hgroup className="automations-inspector-name">
          <h2 ref={heading} tabIndex={-1} data-detail-focus>
            {plan.title}
          </h2>
          {targetName && targetName !== plan.title && <p> · {targetName}</p>}
        </hgroup>
        {close && (
          <Button variant="ghost" onClick={close}>
            关闭详情
          </Button>
        )}
        <Button variant="ghost" onClick={history}>
          查看触发记录
        </Button>
      </header>
      <p>
        {plan.managementKind === "builtin" ? "内置计划" : "用户计划"} · {plan.action.title} · {stateLabel[plan.state]}
      </p>
      <p>
        {consolidation && "检查间隔 · "}
        {plan.scheduleSummary}
      </p>
      {paused && <p role="status">全局暂停中，单条计划的启用设置保留。</p>}
      {consolidation && <p>{plan.state === "paused" && "整理计划已暂停。"}自动检查需同时满足 24 小时和 5 条独立会话。手动整理可跳过这两个门槛。</p>}
      {nextTime && !plan.scheduleSummary.includes(nextTime) && (
        <p>
          {paused ? "原排期 " : consolidation ? "下次检查 " : "下次执行 "}
          <time dateTime={plan.nextAt!}>{nextTime}</time>
        </p>
      )}
      <p>
        来源：{sourceName} · 目标：{targetName}
      </p>
      <details>
        <DisclosureSummary>计划编号与修订</DisclosureSummary>
        <p>计划 ID {plan.planId}</p>
        <p>修订 {plan.revision}</p>
      </details>
      {admitted && <p role="status">已受理手动请求 · 发生 ID {admitted}</p>}
      {plan.lastOccurrence && (
        <div className="automations-latest">
          <p>
            最近触发 · {!consolidation && occurrenceStateLabel[plan.lastOccurrence.state] + " · "}
            <time dateTime={plan.lastOccurrence.at}>{formatMoment(plan.lastOccurrence.at, zone)}</time>
          </p>
          <small>发生 ID {plan.lastOccurrence.occurrenceId}</small>
          {active && consolidation && <KnowledgeReceipt planId={plan.planId} occurrenceId={plan.lastOccurrence.occurrenceId} state={plan.lastOccurrence.state} />}
        </div>
      )}
      {plan.availability.state === "blocked" && <p role="status">{plan.availability.reason === "needs-adjustment" ? "请调整计划" : blockedLabel[plan.availability.reason]}</p>}
      {!writable && <p>当前资料库只读。</p>}
      <AutomationPlanFields sourceName={sourceName} targetName={targetName} registerLeaveGuard={registerLeaveGuard} plan={plan} writable={writable} reload={reload} onSaved={() => feedback("计划已更新")} />
      {plan.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal && writable && plan.state !== "retired" && engine.endpoint.host.kind === "desktop" && <TerminalPlanApproval planId={plan.planId} revision={plan.revision} />}
      <div className="row" data-control-toolbar>
        {writable &&
          plan.policy.allowedOperations
            .filter((op) => op !== "update")
            .map((op) => (
              <Button key={op} disabled={write.busy || !!write.original} onClick={() => setConfirm({ id: plan.planId, revision: plan.revision, operation: op })}>
                {operationLabel[op]}
              </Button>
            ))}
        {source && <Button onClick={source}>打开来源{sourceName}</Button>}
      </div>
      {write.original && !confirm && (
        <Button
          onClick={() => {
            const op = write.original?.capability.split(".").at(-1);
            const original = write.original?.input;
            if (op && Object.hasOwn(operationLabel, op) && original?.["planId"] === plan.planId && typeof original["expectedRevision"] === "string") {
              setConfirm({ id: plan.planId, revision: original["expectedRevision"], operation: op as Operation });
            }
          }}
        >
          核对原请求
        </Button>
      )}
      {write.message && !confirm && <p role="alert">{write.message}</p>}
      {displayed && operation && (
        <Dialog
          open={confirm !== null}
          title={operationLabel[operation]}
          initialFocusRef={cancel}
          onClose={() => {
            if (!write.busy) setConfirm(null);
          }}
          busy={write.busy}
          actions={
            <>
              <Button ref={cancel} disabled={write.busy} onClick={() => setConfirm(null)}>
                取消
              </Button>
              <Button
                variant={operation === "delete" ? "danger" : "primary"}
                loading={write.busy}
                disabled={!writable || changed}
                onClick={() => {
                  if (confirm && writable && !changed) void submit(confirm);
                }}
              >
                {write.original ? "核对原请求" : "确认" + operationLabel[operation]}
              </Button>
            </>
          }
        >
          <p>
            {operationLabel[operation]}「{plan.title}」 · {plan.action.title}
          </p>
          <p>
            {plan.scheduleSummary} · {targetName}
          </p>
          <p className="automations-plan-confirm">计划 ID {plan.planId}</p>
          {operation === "resume" && paused && <p>全局暂停仍生效。恢复全局自动运行后才会按排期触发。</p>}
          {operation === "runNow" && <p>立即运行将产生真实效果。{consolidation && "本次手动整理不改变启用设置或下次检查时间。"}</p>}
          {operation === "delete" && <p>删除后不再自动触发，已有记录保留。</p>}
          {changed && <p role="alert">计划或可用操作已变化，请关闭后重新确认。</p>}
          {write.message && <p role="alert">{write.message}</p>}
        </Dialog>
      )}
    </>
  );
}

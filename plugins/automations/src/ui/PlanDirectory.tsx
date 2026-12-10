import { DOMAIN_AUTOMATION_ACTIONS, type ActionDescriptor, type HcObservationOption, type PlanListPageSchema, type PlanMutationResultSchema, type PlanOperation } from "@huhu/contracts";
import { ActionMenu, AnchoredPopover, Badge, Button, CrossfadeSwitch, DataTable, Dialog, Field, IconButton, MasterDetailPane, SearchBox, Select, controlMotion, useRetainedValue, useWorkbenchFeedback } from "@huhu/ui";
import {
  AutomationPlanFields,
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
import { AutomaticRunControl } from "./AutomaticRunControl.js";
import { NewPlanDialog } from "./NewPlanDialog.js";
import { blockedLabel } from "./plan-presentation.js";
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
const navigation = new WeakMap<ReturnType<typeof useEngine>, { filter: Filters; cursors: string[] }>();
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
  const [filter, setFilter] = useState(navigation.get(engine)?.filter ?? empty);
  const [cursors, setCursors] = useState<string[]>(navigation.get(engine)?.cursors ?? []);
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
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const catalog = useCapability<{ actions: ActionDescriptor[] }>("automations.plans.actions", {}, { enabled: active });
  const list = useCapability<Page>("automations.plans.list", { limit: 20, ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)), ...(cursors.length > 0 && { cursor: cursors.at(-1) }) }, { enabled: active });
  const detail = useCapability<AutomationPlanDetail | null>("automations.plans.read", { planId: id }, { enabled: active && !!id });
  const actions = catalog.data?.actions ?? [];
  const writable = vault.data?.readOnly === false;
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
    navigation.set(engine, { filter, cursors });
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
              <DataTable
                label="计划列表"
                rows={list.data?.plans ?? []}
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
                    cell: (p) => (
                      <Button data-testid="rule-row" aria-label={`打开计划 ${p.title}`} onClick={() => void selectPlan(p.planId)}>
                        {p.title}
                      </Button>
                    ),
                  },
                  {
                    id: "schedule",
                    header: "排期与下次时间",
                    cell: (p) => (
                      <>
                        {p.scheduleSummary}
                        {p.nextAt && <time dateTime={p.nextAt}> · {new Date(p.nextAt).toLocaleString()}</time>}
                      </>
                    ),
                  },
                  {
                    id: "state",
                    header: "状态与最近结果",
                    cell: (p) => (
                      <>
                        <span className={controlMotion.fadeIn} key={p.state}>
                          <Badge tone={p.state === "scheduled" ? "success" : p.state === "blocked" ? "warning" : "neutral"}>{stateLabel[p.state]}</Badge>
                        </span>
                        <span> · {p.lastOccurrence ? occurrenceStateLabel[p.lastOccurrence.state] : "尚未运行"}</span>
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
                      if (!beforeLeave || (await beforeLeave())) onOpenRuns(row.planId);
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
                  <Button disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>
                    上一页
                  </Button>
                  <Button disabled={!list.data?.nextCursor} onClick={() => list.data?.nextCursor && setCursors([...cursors, list.data.nextCursor])}>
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
                            ) : detail.data ? (
                              <Inspector
                                registerLeaveGuard={registerLeaveGuard}
                                key={id}
                                plan={detail.data}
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
    <AnchoredPopover anchor={anchor} open={open} onOpenChange={(next) => !next && close()} onClosed={closed} align="end" autoFocus role="dialog" aria-label="筛选计划" className="automations-filter-popover">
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
  const operations = writable && plan?.revision === row.revision ? plan.policy.allowedOperations.filter((op) => op !== "update") : [];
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
  writable,
  reload,
  source,
  history,
  registerLeaveGuard,
  feedback,
  request,
  handled,
}: {
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
  plan: AutomationPlanDetail;
  writable: boolean;
  reload(): Promise<unknown>;
  source: (() => void) | undefined;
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
  const cancel = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [plan.planId]);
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
          if (inverse.outcome === "completed") feedback("已撤销，" + operationSuccess[next]);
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
  return (
    <>
      <header className="automations-inspector-heading" data-control-toolbar>
        <h2 ref={heading} tabIndex={-1} data-detail-focus>
          {plan.title}
        </h2>
        <Button variant="ghost" onClick={history}>
          查看触发记录
        </Button>
      </header>
      <p>
        {plan.managementKind === "builtin" ? "内置计划" : "用户计划"} · {plan.action.title} · {stateLabel[plan.state]}
      </p>
      <p>{plan.scheduleSummary}</p>
      <PlanTarget plan={plan} />
      {plan.availability.state === "blocked" && <p role="status">{plan.availability.reason === "needs-adjustment" ? "请调整计划" : blockedLabel[plan.availability.reason]}</p>}
      {!writable && <p>当前资料库只读。</p>}
      <AutomationPlanFields registerLeaveGuard={registerLeaveGuard} plan={plan} writable={writable} reload={reload} onSaved={() => feedback("计划已更新")} />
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
        {source && <Button onClick={source}>打开来源{plan.source.plugin === "tasks" ? "任务" : planSourceName(plan.source.plugin)}</Button>}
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
                onClick={() => {
                  if (confirm && writable) void submit(confirm);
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
          {operation === "runNow" && <p>立即运行将产生真实效果。</p>}
          {write.message && <p role="alert">{write.message}</p>}
        </Dialog>
      )}
    </>
  );
}

function PlanTarget({ plan }: { plan: AutomationPlanDetail }) {
  const target = plan.target;
  const task = useCapability<{ title: string }>("tasks.read", { id: target.id }, { enabled: target.kind === "task" });
  const spaces = useCapability<{ id: string; name: string }[]>("homecli.workspaces.local.list", {}, { enabled: target.kind === "space" });
  const drafts = useCapability<{ drafts: { draftId: string; subject: string }[] }>("mail.drafts.automationChoices", {}, { enabled: target.kind === "mail-draft" });
  const sessions = useCapability<{ id: string; name: string }[]>("homecli.sessions.list", {}, { enabled: target.kind === "homecli-observation" && !target.id.startsWith("[") });
  const observations = useCapability<HcObservationOption[]>("homecli.sessions.observationTargets", {}, { enabled: target.kind === "homecli-observation" && target.id.startsWith("[") });
  const vault = useCapability<{ name: string }>("vault.info", {}, { enabled: target.kind === "vault" });
  const account = useCapability<{ accounts: { accountId: string; definition: { settings: { label: string; email: string } } }[] }>("mail.accounts.list", {}, { enabled: target.kind === "mail-account" });
  const accountSettings = account.data?.accounts.find(({ accountId }) => accountId === target.id)?.definition.settings;
  const recurring = target.kind === "ledger-recurring" ? recurringBook(target.id) : undefined;
  const entries = useCapability<{ rows: { rule: { planId: string; memo: string | null } }[] }>("ledger.recurring.list", { bookId: recurring }, { enabled: !!recurring });
  const memo = entries.data?.rows.find(({ rule }) => rule.planId === plan.planId)?.rule.memo;
  const label = plan.action.selectors.find((selector) => selector.selectorId === plan.action.targetSelectorId)?.label;
  const name =
    task.data?.title ??
    spaces.data?.find(({ id }) => id === target.id)?.name ??
    drafts.data?.drafts.find(({ draftId }) => draftId === target.id)?.subject ??
    sessions.data?.find(({ id }) => id === target.id)?.name ??
    observations.data?.find(({ target: t }) => JSON.stringify([t.kind, t.id, t.coreId, t.machineId, ...("processGeneration" in t ? [t.processGeneration] : [])]) === target.id)?.title ??
    (target.kind === "vault" ? (vault.data?.name ?? "当前资料库") : null);
  return label ? (
    <p>
      {label} · {name || plan.title}
    </p>
  ) : null;
}

const recurringTarget = z.tuple([z.string(), z.string()]);
function recurringBook(id: string) {
  try {
    return recurringTarget.safeParse(JSON.parse(id)).data?.[0];
  } catch {
    return undefined;
  }
}

import { DOMAIN_AUTOMATION_ACTIONS, type ActionDescriptor, type PlanListPageSchema, type PlanOperation } from "@huhu/contracts";
import { Button, DataTable, Dialog, MasterDetailPane, Select } from "@huhu/ui";
import {
  AutomationPlanFields,
  readAutomationPlanLink,
  requestAutomationSource,
  requestOpenAgentSession,
  requestOpenTask,
  useCapability,
  useEngine,
  useModuleIcons,
  useSettingsPages,
  usePlanSubmission,
  writeAutomationPlanLink,
  type AutomationPlanDetail,
  type ModuleProps,
} from "@huhu/workbench";
import { useEffect, useId, useRef, useState } from "react";
import type { z } from "zod";
import { AutomaticRunControl } from "./AutomaticRunControl.js";
import { NewPlanDialog } from "./NewPlanDialog.js";
import { blockedLabel } from "./plan-presentation.js";
import { planSourceName } from "../shared/plan-directory.js";
import { occurrenceStateLabel } from "./OccurrenceDetail.js";
import { TerminalPlanApproval } from "./TerminalApproval.js";

type Page = z.infer<typeof PlanListPageSchema>;
type Filters = { managementKind: string; actionId: string; sourcePlugin: string; state: string; query: string };
const empty: Filters = { managementKind: "", actionId: "", sourcePlugin: "", state: "", query: "" };
const stateLabel = { scheduled: "已安排", paused: "已暂停", blocked: "受阻", finished: "已结束", retired: "已移除" };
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
  const [creating, setCreating] = useState(false);
  const filterLabels = useId();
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
    } else setCreating(true);
    onPlanRequestHandled?.();
  }, [active, requestedPlan, onPlanRequestHandled, engine.vaultId]);
  const change = async (key: keyof Filters, value: string) => {
    if (beforeLeave && !(await beforeLeave())) return;
    setFilter({ ...filter, [key]: value });
    setCursors([]);
    select(null);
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
  if (!active) return null;
  return (
    <section className="automations-plan-directory" data-testid="plan-directory">
      <header className="automations-plan-heading">
        <h1>计划</h1>
        <AutomaticRunControl compact />
        {canCreate && <Button onClick={() => setCreating(true)}>新建计划</Button>}
      </header>
      <div className="automations-plan-filters" data-control-toolbar>
        <label>
          搜索计划
          <input ref={fallback} type="search" maxLength={256} value={filter.query} onChange={(e) => change("query", e.currentTarget.value)} />
        </label>
        <label>
          <span id={filterLabels + "-managementKind"}>管理方式</span>
          <Select aria-labelledby={filterLabels + "-managementKind"} value={filter.managementKind} onChange={(e) => change("managementKind", e.currentTarget.value)}>
            <option value="">全部</option>
            <option value="builtin">内置</option>
            <option value="user">用户创建</option>
          </Select>
        </label>
        <label>
          <span id={filterLabels + "-sourcePlugin"}>来源</span>
          <Select aria-labelledby={filterLabels + "-sourcePlugin"} value={filter.sourcePlugin} onChange={(e) => change("sourcePlugin", e.currentTarget.value)}>
            <option value="">全部来源</option>
            {Array.from(new Set([...actions.map((a) => a.pluginId), ...(list.data?.plans.map((p) => p.source.plugin) ?? []), filter.sourcePlugin].filter(Boolean))).map((id) => (
              <option key={id} value={id}>
                {planSourceName(id)}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span id={filterLabels + "-actionId"}>动作</span>
          <Select aria-labelledby={filterLabels + "-actionId"} value={filter.actionId} onChange={(e) => change("actionId", e.currentTarget.value)}>
            <option value="">全部动作</option>
            {actions.map((a) => (
              <option key={a.actionId} value={a.actionId}>
                {a.title}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span id={filterLabels + "-state"}>状态</span>
          <Select aria-labelledby={filterLabels + "-state"} value={filter.state} onChange={(e) => change("state", e.currentTarget.value)}>
            <option value="">全部状态</option>
            {Object.entries(stateLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </label>
      </div>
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
                      <Button
                        data-testid="rule-row"
                        aria-label={`打开自动化 ${p.title}`}
                        onClick={async () => {
                          if (!beforeLeave || (await beforeLeave())) select(p.planId);
                        }}
                      >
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
                        {stateLabel[p.state]} · {p.lastOccurrence ? occurrenceStateLabel[p.lastOccurrence.state] : "尚未运行"}
                      </>
                    ),
                  },
                ]}
              />
              {(cursors.length > 0 || list.data?.nextCursor) && (
                <div>
                  <Button disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>
                    上一页
                  </Button>
                  <Button disabled={!list.data?.nextCursor} onClick={() => list.data?.nextCursor && setCursors([...cursors, list.data.nextCursor])}>
                    下一页
                  </Button>
                </div>
              )}
            </section>
          }
          detail={
            id ? (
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
            ) : null
          }
        />
      </div>
      {creating && (
        <NewPlanDialog
          registerLeaveGuard={registerLeaveGuard}
          actions={actions}
          close={() => setCreating(false)}
          saved={(p) => {
            setCreating(false);
            select(p);
            void list.refetch();
          }}
        />
      )}
    </section>
  );
}

function Inspector({
  plan,
  writable,
  reload,
  source,
  history,
  registerLeaveGuard,
}: {
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
  plan: AutomationPlanDetail;
  writable: boolean;
  reload(): Promise<unknown>;
  source: (() => void) | undefined;
  history(): void;
}) {
  const write = usePlanSubmission("operate:" + plan.planId);
  const engine = useEngine();
  const [confirm, setConfirm] = useState<Exclude<PlanOperation, "update"> | null>(null);
  const [feedback, setFeedback] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);
  const revision = useRef(plan.revision);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [plan.planId]);
  const operation = confirm;
  return (
    <>
      <h2 ref={heading} tabIndex={-1} data-detail-focus>
        {plan.title}
      </h2>
      <p>
        {plan.managementKind === "builtin" ? "内置计划" : "用户计划"} · {plan.action.title} · {stateLabel[plan.state]}
      </p>
      <p>{plan.scheduleSummary}</p>
      {plan.availability.state === "blocked" && <p role="status">{plan.availability.reason === "needs-adjustment" ? "请调整计划" : blockedLabel[plan.availability.reason]}</p>}
      {!writable && <p>当前资料库只读。</p>}
      <AutomationPlanFields registerLeaveGuard={registerLeaveGuard} plan={plan} writable={writable} reload={reload} />
      {plan.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal && writable && plan.state !== "retired" && engine.endpoint.host.kind === "desktop" && <TerminalPlanApproval planId={plan.planId} revision={plan.revision} />}
      <div className="row">
        {writable &&
          plan.policy.allowedOperations
            .filter((op) => op !== "update")
            .map((op) => (
              <Button
                key={op}
                disabled={write.busy || !!write.original}
                onClick={() => {
                  revision.current = plan.revision;
                  setConfirm(op);
                }}
              >
                {operationLabel[op]}
              </Button>
            ))}
        {source && <Button onClick={source}>打开来源{plan.source.plugin === "tasks" ? "任务" : planSourceName(plan.source.plugin)}</Button>}
        <Button onClick={history}>查看触发记录</Button>
      </div>
      {write.original && !confirm && (
        <Button
          onClick={() => {
            const op = write.original?.capability.split(".").at(-1);
            if (op && Object.hasOwn(operationLabel, op)) setConfirm(op as keyof typeof operationLabel);
          }}
        >
          核对原请求
        </Button>
      )}
      {feedback && <p role="status">{feedback}</p>}
      {write.message && <p role="alert">{write.message}</p>}
      {operation && (
        <Dialog
          open
          title={operationLabel[operation]}
          initialFocusRef={cancel}
          onClose={() => {
            if (!write.busy) setConfirm(null);
          }}
          busy={write.busy}
        >
          <p>
            {operationLabel[operation]}「{plan.title}」 · {plan.action.title}
          </p>
          <Button ref={cancel} disabled={write.busy} onClick={() => setConfirm(null)}>
            取消
          </Button>
          {operation === "runNow" && <p>立即运行将产生真实效果。</p>}
          <Button
            disabled={write.busy}
            onClick={async () => {
              const result = await write.submit("automations.plans." + operation, { planId: plan.planId, expectedRevision: revision.current });
              if (result) {
                setConfirm(null);
                setFeedback(result.outcome === "admitted" ? "已受理 " + result.occurrence.occurrenceId : result.outcome === "completed" ? "计划已更新。" : "");
                await reload();
              }
            }}
          >
            {write.original ? "核对原请求" : "确认" + operationLabel[operation]}
          </Button>
        </Dialog>
      )}
    </>
  );
}

import type { PlanSummary, TaskDto } from "@huhu/contracts";
import { Button, FormDialog, ScheduledInstantField } from "@huhu/ui";
import { AutomationPlanLink, CapabilityError, createPlanIntentId, useCapability, useDiscoveredCapabilities, useEngine, useTaskAutomationViews, useWorkbenchTimeZone, WorkbenchTimeZoneStatus, type ModuleProps } from "@huhu/workbench";
import { useRef, useState } from "react";

type PlanPage = { plans: PlanSummary[]; nextCursor: string | null };

export function TaskReminderPlans({ task, writable, onNavigate }: { task: TaskDto; writable: boolean; onNavigate: ModuleProps["onNavigate"] }) {
  const engine = useEngine();
  const automationViews = useTaskAutomationViews();
  const PlanScheduleControls = automationViews?.PlanScheduleControls;
  const capabilities = useDiscoveredCapabilities();
  const has = (name: string) => capabilities.data?.some((entry) => entry.name === name);
  const canList = has("automations.plans.list");
  const canCreate = has("automations.plans.createTaskReminder");
  const canChange = has("automations.plans.submit") && Boolean(PlanScheduleControls);
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const plans = useCapability<PlanPage>("automations.plans.list", { source: { plugin: "tasks", object: { kind: "task", id: task.id } }, ...(cursor && { cursor }) }, { enabled: canList !== false });
  const settings = useWorkbenchTimeZone();
  const { zone } = settings;
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState<{ intentId: string; scheduledFor: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);
  const [error, setError] = useState("");
  const block = !writable
    ? "当前任务或资料库只读，无法修改提醒。"
    : canList === false
      ? "自动化计划不可用，无法读取提醒。"
      : (capabilities.error?.message ?? plans.error?.message ?? (canCreate === false || (Boolean(capabilities.data) && !canChange) ? "当前会话的自动化计划能力受限。" : ""));
  const canSave = scheduledFor !== null && zone !== null && writable && canCreate;

  async function save() {
    if (submitted.current || !writable || !canCreate || (!pending && !canSave)) return;
    const input = pending ?? { intentId: createPlanIntentId(), scheduledFor: scheduledFor! };
    submitted.current = true;
    setBusy(true);
    setPending(input);
    setError("");
    try {
      await engine.call<PlanSummary>("automations.plans.createTaskReminder", { ...input, taskId: task.id }, { write: true, idempotencyKey: input.intentId, intentKey: input.intentId });
      setCreating(false);
      setPending(null);
      setCursors([]);
      await plans.refetch();
    } catch (failure) {
      if (failure instanceof CapabilityError) {
        const outcome = failure.details?.["outcome"];
        if (outcome === "not-accepted" || (outcome !== "unknown" && !["INTERNAL", "UNAUTHENTICATED", "WRITE_PARTIAL"].includes(failure.code))) setPending(null);
      }
      setError(failure instanceof Error ? failure.message : "暂时无法确认提醒是否已保存。");
    } finally {
      submitted.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="hu-tw-detail-section" data-testid="detail-reminders">
      <h3>提醒</h3>
      {block ? <p role="status">{block}</p> : plans.isLoading ? <p role="status">正在读取提醒…</p> : null}
      {plans.data?.plans
        .filter(({ action, trigger }) => action.capability === "notifications.create" || action.capability === "automations.runNow" || trigger.kind === "observe")
        .map((plan) => (
          <div key={plan.planId} className="tasks-reminder-read" data-plan-id={plan.planId}>
            <span>{plan.title}</span>
            {plan.trigger.kind === "once" ? (
              <time dateTime={plan.trigger.scheduledFor}>{zone ? new Date(plan.trigger.scheduledFor).toLocaleString(undefined, { timeZone: zone }) : plan.trigger.scheduledFor}</time>
            ) : plan.trigger.kind === "cron" ? (
              <span>{automationViews?.describePlanTrigger(plan.trigger, zone) ?? plan.trigger.expression}</span>
            ) : null}
            <small>{plan.lastOccurrence?.state === "unknown" ? "待核实" : plan.lastOccurrence?.state === "completed" ? "已递送" : plan.intent === "paused" ? "已暂停" : plan.availability.state === "blocked" ? "暂不可用" : "待触发"}</small>
            {writable && canChange && PlanScheduleControls ? <PlanScheduleControls plan={plan} changed={() => plans.refetch()} /> : null}
            <AutomationPlanLink planId={plan.planId} onNavigate={onNavigate} label={`在中心管理 · ${plan.title}`} />
          </div>
        ))}
      {cursor || plans.data?.nextCursor ? (
        <div className="tasks-organization-bar">
          <Button disabled={!cursor} onClick={() => setCursors(cursors.slice(0, -1))}>
            上一页提醒
          </Button>
          <Button
            disabled={!plans.data?.nextCursor}
            onClick={() => {
              if (plans.data?.nextCursor) setCursors([...cursors, plans.data.nextCursor]);
            }}
          >
            下一页提醒
          </Button>
        </div>
      ) : null}
      {writable && canCreate && task.status !== "completed" && plans.data ? (
        <Button
          onClick={() => {
            setScheduledFor(null);
            setError("");
            setCreating(true);
          }}
        >
          添加提醒
        </Button>
      ) : null}
      {creating ? (
        <FormDialog
          open
          busy={busy}
          title="添加任务提醒"
          onClose={() => {
            if (!busy) {
              setCreating(false);
              setPending(null);
            }
          }}
          error={error}
          main={<p>提醒任务「{task.title}」。</p>}
          aside={
            <>
              <WorkbenchTimeZoneStatus status={settings} />
              <ScheduledInstantField label="提醒时间" value={scheduledFor} timeZone={zone} onChange={setScheduledFor} disabled={busy || pending !== null} />
            </>
          }
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          actions={(formId) => (
            <>
              <Button
                disabled={busy}
                onClick={() => {
                  setCreating(false);
                  setPending(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" form={formId} variant="primary" disabled={!writable || !canCreate || (!pending && !canSave) || busy}>
                {pending ? "核对原提醒" : "保存提醒"}
              </Button>
            </>
          )}
        />
      ) : null}
    </section>
  );
}

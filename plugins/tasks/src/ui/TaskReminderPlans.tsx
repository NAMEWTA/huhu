import { createTaskReminderWrite, futureReminderTime, type PlanSummary, type TaskDto } from "@huhu/contracts";
import { Button, FormDialog, ScheduledInstantField } from "@huhu/ui";
import { AutomationPlanLink, CapabilityError, createPlanIntentId, useCapability, useDiscoveredCapabilities, useEngine, useTaskAutomationViews, useWorkbenchTimeZone, WorkbenchTimeZoneStatus, type ModuleProps } from "@huhu/workbench";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";

type PlanPage = { plans: PlanSummary[]; nextCursor: string | null };

type ReminderWrite = ReturnType<typeof createTaskReminderWrite>;
const pendingWrites = new WeakMap<ReturnType<typeof useEngine>, Map<string, ReminderWrite>>();

function reminderWrite(engine: ReturnType<typeof useEngine>, taskId: string) {
  const writes = pendingWrites.get(engine) ?? new Map<string, ReminderWrite>();
  pendingWrites.set(engine, writes);
  const existing = writes.get(taskId);
  if (existing) return existing;
  const write = createTaskReminderWrite(createPlanIntentId, CapabilityError);
  write.subscribe(() => {
    if (write.snapshot().pending) writes.set(taskId, write);
    else if (writes.get(taskId) === write) writes.delete(taskId);
  });
  return write;
}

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
  const [creating, setCreating] = useState<"open" | "closing" | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const write = useMemo(() => reminderWrite(engine, task.id), [engine, task.id]);
  const { pending, error, busy } = useSyncExternalStore(write.subscribe, write.snapshot);
  const block = !writable
    ? "当前任务或资料库只读，无法修改提醒。"
    : canList === false
      ? "自动化计划不可用，无法读取提醒。"
      : (capabilities.error?.message ?? plans.error?.message ?? (canCreate === false || (Boolean(capabilities.data) && !canChange) ? "当前会话的自动化计划能力受限。" : ""));
  const [expiredOnSubmit, setExpiredOnSubmit] = useState(false);
  const validTime = futureReminderTime(scheduledFor);
  const canSave = zone !== null && validTime;
  const close = () => setCreating("closing");

  async function save() {
    if (creating !== "open" || busy || !writable || !canCreate) return;
    if (!pending && scheduledFor && !futureReminderTime(scheduledFor)) {
      setExpiredOnSubmit(true);
      return;
    }
    const saved = await write.save(engine.call.bind(engine), canSave && scheduledFor && task.status !== "completed" ? { taskId: task.id, scheduledFor } : null);
    if (!saved) return;
    close();
    setCursors([]);
    void plans.refetch();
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
      {writable && canCreate && (pending || (task.status !== "completed" && plans.data)) ? (
        <Button
          disabled={busy}
          onClick={() => {
            if (creating === "open") return;
            setScheduledFor(pending?.scheduledFor ?? null);
            setExpiredOnSubmit(false);
            if (!pending) write.clearError();
            setCreating("open");
          }}
        >
          {pending ? "核对原提醒" : "添加提醒"}
        </Button>
      ) : null}
      {creating ? (
        <FormDialog
          open={creating === "open"}
          onClosed={() => setCreating((current) => (current === "closing" ? null : current))}
          busy={busy}
          className="tasks-form-dialog"
          title="添加任务提醒"
          {...(!zone || pending ? { initialFocusRef: cancel } : {})}
          onClose={close}
          error={error}
          main={
            <>
              {pending ? <p>提醒保存结果尚待核对。请继续核对原提醒。</p> : null}
              <WorkbenchTimeZoneStatus status={settings} />
              <div className="tasks-reminder-time" data-has-time={Boolean(pending?.scheduledFor ?? scheduledFor)}>
                <ScheduledInstantField
                  label="提醒时间"
                  value={pending?.scheduledFor ?? scheduledFor}
                  timeZone={zone}
                  onChange={(value) => {
                    setScheduledFor(value);
                    setExpiredOnSubmit(false);
                    if (error) write.clearError();
                  }}
                  disabled={busy || pending !== null}
                  {...(!pending && (expiredOnSubmit || (scheduledFor && !validTime)) && { error: "请选择未来时刻。" })}
                />
              </div>
            </>
          }
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          actions={(formId) => (
            <>
              <Button ref={cancel} disabled={busy} onClick={close}>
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

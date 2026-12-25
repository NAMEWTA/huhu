import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import {
  TASK_AUTOMATION_ACTIONS,
  createTaskReminderWrite,
  futureReminderTime,
  type PlanListPageSchema,
  type PlanSchedule,
  type TaskDto,
} from "@huhu/contracts";
import { ContentButton } from "@huhu/ui/controls";
import { isLaterDstOverlap, formatVaultInstant } from "@huhu/contracts/vault-time";
import { AnchoredPopover, ChoiceSwitch, Button, IconButton, Select } from "@huhu/ui";
import { DateTimeField } from "@huhu/ui/date-controls";
import {
  CapabilityError,
  createPlanIntentId,
  useCapability,
  useDiscoveredCapabilities,
  useEngine,
  useModuleIcons,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  writeAutomationPlanLink,
  type ModuleProps,
} from "@huhu/workbench";
import { usePlanSubmission, type AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Bell, ChevronRight, Pencil, Plus, Trash2, X } from "lucide-react";
import { leaveTaskDetail } from "./detail-draft.js";
import type { z } from "zod";
type PlanPage = z.infer<typeof PlanListPageSchema>;

type ReminderWrite = ReturnType<typeof createTaskReminderWrite>;
const pendingWrites = new WeakMap<ReturnType<typeof useEngine>, Map<string, ReminderWrite>>();

export function reminderWrite(engine: ReturnType<typeof useEngine>, taskId: string, initialIntentId?: string) {
  const writes = pendingWrites.get(engine) ?? new Map<string, ReminderWrite>();
  pendingWrites.set(engine, writes);
  const existing = writes.get(taskId);
  if (existing) return existing;
  const write = createTaskReminderWrite(() => {
    const id = initialIntentId ?? createPlanIntentId();
    initialIntentId = undefined;
    return id;
  }, CapabilityError);
  write.subscribe(() => {
    if (write.snapshot().pending) writes.set(taskId, write);
    else if (writes.get(taskId) === write) writes.delete(taskId);
  });
  return write;
}

type Reminder = PlanPage["plans"][number];
type Rule = "once" | "daily" | "weekly";
type ReminderFocus = { planId: string; action: "edit" | "delete" | "switch" } | { action: "add" };
type Draft = { original?: Reminder; at: string | null; rule: Rule; zone: string | null };
const labels = { once: "一次性", daily: "每日", weekly: "每周" };
export function reminderSchedule(at: string, rule: Rule, zone: string): PlanSchedule {
  if (rule === "once") return { kind: "once", at };
  const local = new TZDate(at, zone);
  return {
    kind: "calendar",
    frequency: rule,
    time: format(local, "HH:mm"),
    startOn: format(local, "yyyy-MM-dd"),
    ...(rule === "weekly" && { weekdays: [local.getDay()] }),
  };
}
async function readReminderPages(
  engine: ReturnType<typeof useEngine>,
  taskId: string,
  first: string | undefined,
  active: () => boolean,
  signal?: AbortSignal,
) {
  const seen = new Set<string>();
  const rows: Reminder[] = [];
  let cursor = first;
  do {
    if (!active()) throw new Error("已停止核对提醒。");
    if (cursor && seen.has(cursor)) throw new Error("提醒列表游标重复，请重新读取。");
    if (cursor) seen.add(cursor);
    const page: PlanPage = await engine.call(
      "automations.plans.list",
      { limit: 100, reminderTaskId: taskId, ...(cursor && { cursor }) },
      signal ? { signal } : undefined,
    );
    rows.push(...page.plans);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return rows;
}

// Creation may have reached the task store, the reminder store, or both.
export async function recoverTaskReminder(
  engine: ReturnType<typeof useEngine>,
  task: TaskDto,
  scheduledFor: string,
  intentId: string,
  active: () => boolean,
) {
  const rows = await readReminderPages(engine, task.id, undefined, active);
  if (!active()) throw new Error("已停止核对提醒。");
  const writes = pendingWrites.get(engine);
  const pending = writes?.get(task.id)?.snapshot().pending;
  if (rows.some((row) => row.nextAt && Date.parse(row.nextAt) === Date.parse(scheduledFor))) {
    if (pending?.intentId === intentId) writes?.delete(task.id);
    return;
  }
  if (rows.some((row) => !row.nextAt) || (pending && pending.intentId !== intentId))
    throw new Error("已有提醒的时间或结果无法确认，请先在任务详情核对。");
  if (task.readOnly || task.status !== "open" || !futureReminderTime(scheduledFor))
    throw new Error("当前任务或原计划时间已不允许添加提醒，请在任务详情核对。");
  const write = reminderWrite(engine, task.id, intentId);
  const plan = await write.save(engine.call.bind(engine), { taskId: task.id, scheduledFor });
  if (!plan) throw new Error(write.snapshot().error || "提醒保存结果尚待核对。");
}

function useReminders(taskId: string, enabled: boolean) {
  const engine = useEngine();
  const first = useCapability<PlanPage>("automations.plans.list", { limit: 100, reminderTaskId: taskId }, { enabled });
  const [tail, setTail] = useState<{ stamp: number; rows: Reminder[]; error?: string }>();
  const cursor = first.data?.nextCursor;
  const stamp = first.dataUpdatedAt;
  useEffect(() => {
    if (!enabled || !cursor) return;
    const controller = new AbortController();
    async function load() {
      const rows = await readReminderPages(
        engine,
        taskId,
        cursor ?? undefined,
        () => !controller.signal.aborted,
        controller.signal,
      );
      if (!controller.signal.aborted) setTail({ stamp, rows });
    }
    void load().catch((error) => {
      if (!controller.signal.aborted) setTail({ stamp, rows: [], error: String(error) });
    });
    return () => controller.abort();
  }, [cursor, enabled, engine, stamp, taskId]);
  const error = first.error?.message || (cursor && tail?.stamp === stamp ? tail?.error : undefined);
  const rows =
    enabled && first.data && !error && (!cursor || tail?.stamp === stamp)
      ? [
          ...new Map(
            [...first.data.plans, ...(cursor ? (tail?.rows ?? []) : [])].map((row) => [row.planId, row]),
          ).values(),
        ]
      : undefined;
  return { rows, error, reload: first.refetch };
}

function ruleOf(plan: Reminder, detail: AutomationPlanDetail | null | undefined): Rule | null {
  if (detail?.revision === plan.revision) {
    const value = (path: string) =>
      detail.policy.fieldValues[path]?.safeValue ??
      detail.policy.fixedFields.find((field) => field.path === path)?.safeValue;
    if (value("trigger.kind") === "once") return "once";
    const frequency = value("trigger.frequency");
    if (frequency === "weekly" || frequency === "daily") return frequency;
  }
  // 目录摘要只用于展示。隐藏排期时禁止将未知规则当成一次性写回。
  return plan.scheduleSummary.startsWith("每周")
    ? "weekly"
    : plan.scheduleSummary.startsWith("每日")
      ? "daily"
      : plan.scheduleSummary.startsWith("一次性")
        ? "once"
        : null;
}
function scheduledAt(plan: Reminder, detail: AutomationPlanDetail | null | undefined, zone: string | null) {
  if (plan.nextAt) return plan.nextAt;
  const fields = detail?.policy.fieldValues;
  const at = fields?.["trigger.at"]?.safeValue;
  if (typeof at === "string") return at;
  const day = fields?.["trigger.startOn"]?.safeValue;
  const time = fields?.["trigger.time"]?.safeValue;
  if (typeof day !== "string" || typeof time !== "string" || !zone) return null;
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new TZDate(year!, month! - 1, date!, hour!, minute!, zone).toISOString();
}

function ReminderRow({
  plan,
  zone,
  busy,
  can,
  edit,
  remove,
  toggle,
}: {
  plan: Reminder;
  zone: string | null;
  busy: boolean;
  can(op: string): boolean;
  edit(value: Draft): void;
  remove(): void;
  toggle(): void;
}) {
  const detail = useCapability<AutomationPlanDetail | null>(
    "automations.plans.read",
    { planId: plan.planId },
    { enabled: !plan.nextAt && can("read") },
  );
  const at = scheduledAt(plan, detail.data, zone);
  const enabled = plan.intent === "enabled";
  const state =
    plan.state === "finished" ? "已结束" : plan.state === "blocked" ? "暂不可用" : enabled ? "已启用" : "已暂停";
  const label = at ? formatVaultInstant(at, zone) : plan.scheduleSummary;
  const rule = ruleOf(plan, detail.data);
  return (
    <div className="tasks-reminder-read" data-plan-id={plan.planId} data-plan-revision={plan.revision}>
      <div>
        <time dateTime={at ?? undefined} title={label}>
          {label}
        </time>
        <small>
          {rule ? labels[rule] : "排期不可见"} · {state}
        </small>
      </div>
      <ChoiceSwitch
        checked={enabled}
        label={"启用提醒 " + label}
        disabled={busy || !can(enabled ? "pause" : "resume") || plan.state === "finished"}
        onChange={toggle}
      />
      <IconButton
        icon={Pencil}
        label="编辑提醒"
        disabled={busy || !can("update") || !rule || !at}
        onClick={() => {
          if (rule) edit({ original: plan, at, rule, zone });
        }}
      />
      <IconButton icon={Trash2} label="删除提醒" disabled={busy || !can("delete")} onClick={remove} />
    </div>
  );
}
export function TaskReminderPlans({
  task,
  writable,
  onNavigate,
  onSaved,
}: {
  task: TaskDto;
  writable: boolean;
  onNavigate: ModuleProps["onNavigate"];
  onSaved?(): void;
}) {
  const engine = useEngine();
  const modules = useModuleIcons();
  const caps = useDiscoveredCapabilities();
  const has = (op: string) => caps.data?.some((entry) => entry.name === "automations.plans." + op);
  const plans = useReminders(task.id, has("list") === true);
  const settings = useWorkbenchTimeZone();
  const { zone } = settings;
  const write = useMemo(() => reminderWrite(engine, task.id), [engine, task.id]);
  const once = useSyncExternalStore(write.subscribe, write.snapshot);
  const mutation = usePlanSubmission("task-reminders:" + task.id);
  const pending = once.pending;
  const busy = once.busy || mutation.busy;
  const can = (op: string) =>
    !!has(op) &&
    (op === "read" || (writable && (!["update", "createUser", "resume"].includes(op) || task.status === "open")));
  const [open, setOpen] = useState(false);
  const [focusTarget, setFocusTarget] = useState<ReminderFocus | null>(null);
  const anchor = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [remove, setRemove] = useState<Reminder | null>(null);
  const [expired, setExpired] = useState(false);
  const [unresolved, setUnresolved] = useState(false);

  const block = caps.error?.message ?? (has("list") === false ? "自动化计划不可用" : plans.error);
  const count = block ? "暂不可用" : plans.rows ? plans.rows.length + " 个计划" : "正在读取…";
  const current = draft?.original && plans.rows?.find((row) => row.planId === draft.original?.planId);
  const conflict = draft?.original && plans.rows && current?.revision !== draft.original.revision;
  const dstLaterRepeat = !!draft && draft.rule !== "once" && isLaterDstOverlap(draft.at, zone);
  const saveAllowed =
    !!draft &&
    !!plans.rows &&
    !!zone &&
    zone === draft.zone &&
    !unresolved &&
    !dstLaterRepeat &&
    futureReminderTime(draft.at) &&
    !conflict &&
    can(draft.original ? "update" : "createUser");
  function back(target?: ReminderFocus) {
    setFocusTarget(
      target ??
        (draft?.original
          ? { planId: draft.original.planId, action: "edit" }
          : remove
            ? { planId: remove.planId, action: "delete" }
            : { action: "add" }),
    );
    setRemove(null);
    setDraft(null);
    setUnresolved(false);
  }
  const editing = !!draft;
  const recovering = !!pending;
  const rowsReady = !!plans.rows;
  const draftPlanId = draft?.original?.planId;
  useLayoutEffect(() => {
    if (!open) return;
    if (remove || (editing && recovering)) {
      cancel.current?.focus();
      return;
    }
    if (editing) {
      cancel.current?.closest(".tasks-reminder-form")?.querySelector<HTMLElement>("[data-segment]")?.focus();
      return;
    }
  }, [open, draftPlanId, editing, remove, recovering]);
  useLayoutEffect(() => {
    if (!open || editing || remove || !focusTarget || busy || !rowsReady || !list.current || !scrollArea.current)
      return;
    scrollArea.current.scrollTop = scroll.current;
    let target: HTMLButtonElement | null | undefined;
    if (focusTarget.action !== "add") {
      const row = [...list.current.querySelectorAll<HTMLElement>("[data-plan-id]")].find(
        (entry) => entry.dataset["planId"] === focusTarget.planId,
      );
      const selector = {
        edit: '[aria-label="编辑提醒"]',
        delete: '[aria-label="删除提醒"]',
        switch: '[role="switch"]',
      }[focusTarget.action];
      target = row?.querySelector<HTMLButtonElement>(selector);
    }
    if (target && !target.disabled) target.focus({ preventScroll: true });
    else {
      const add = scrollArea.current.querySelector<HTMLButtonElement>("[data-add-reminder]");
      if (add && !add.disabled) add.focus();
      else closeButton.current?.focus({ preventScroll: true });
    }
    setFocusTarget(null);
  }, [open, editing, remove, busy, rowsReady, focusTarget]);
  function rememberScroll() {
    scroll.current = scrollArea.current?.scrollTop ?? 0;
  }
  function edit(value: Draft) {
    rememberScroll();
    setExpired(false);
    setDraft(value);
    write.clearError();
  }
  async function refresh(target?: ReminderFocus) {
    back(target);
    onSaved?.();
    await plans.reload();
  }
  function mutationFocus(op: string, input: Record<string, unknown>): ReminderFocus | undefined {
    if (typeof input.planId !== "string") return undefined;
    if (op === "pause" || op === "resume") return { planId: input.planId, action: "switch" };
    if (op !== "delete") return undefined;
    const rows = plans.rows ?? [];
    const index = rows.findIndex((row) => row.planId === input.planId);
    const neighbor = index < 0 ? rows[0] : (rows[index + 1] ?? rows[index - 1]);
    return neighbor ? { planId: neighbor.planId, action: "delete" } : { action: "add" };
  }
  async function submit(op: string, input: Record<string, unknown>) {
    if (busy || !writable) return;
    const target = mutationFocus(op, input);
    const result = await mutation.submit("automations.plans." + op, input);
    if (result?.outcome === "completed") await refresh(target);
    else if (result?.outcome === "not-accepted") {
      if (remove) back();
      await plans.reload();
    }
  }
  async function save() {
    if (busy || !writable || !draft) return;
    if (!pending && !futureReminderTime(draft.at)) {
      setExpired(true);
      return;
    }
    if (pending || (!draft.original && draft.rule === "once")) {
      if (!pending && !saveAllowed) return;
      const result = await write.save(
        engine.call.bind(engine),
        pending ? null : draft.at ? { taskId: task.id, scheduledFor: draft.at } : null,
      );
      if (result) await refresh();
      return;
    }
    if (!saveAllowed || !draft.at || !zone) return;
    const trigger = reminderSchedule(draft.at, draft.rule, zone);
    if (draft.original) {
      await submit("update", {
        planId: draft.original.planId,
        expectedRevision: draft.original.revision,
        patch: Object.fromEntries(Object.entries(trigger).map(([key, value]) => ["trigger." + key, value])),
      });
    } else
      await submit("createUser", {
        actionId: TASK_AUTOMATION_ACTIONS.reminder,
        target: { kind: "task", id: task.id },
        intent: "enabled",
        params: {},
        trigger,
      });
  }
  function close() {
    if (!busy) {
      setOpen(false);
      back();
      scroll.current = 0;
      setFocusTarget(null);
    }
  }
  const selected = draft?.original ?? plans.rows?.[0];
  return (
    <>
      <ContentButton
        ref={anchor}
        variant="property"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="task-reminders"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Bell size={16} aria-hidden />
        提醒<span className="tasks-prop-value">{count}</span>
        <ChevronRight size={14} aria-hidden />
      </ContentButton>
      <AnchoredPopover
        variant="panel"
        role="dialog"
        aria-label="提醒计划"
        data-task-reminder-surface=""
        anchor={anchor.current}
        returnFocus={anchor.current}
        open={open}
        canDismiss={() => !busy}
        onOpenChange={(value) => {
          if (!value) close();
        }}
        align="end"
      >
        <div className="tasks-reminder-panel" data-testid="detail-reminders">
          <header>
            <strong>提醒 · {count}</strong>
            {onNavigate && modules.automations && (
              <IconButton
                label="在自动化中查看"
                icon={ArrowUpRight}
                onClick={() =>
                  leaveTaskDetail(engine, () => {
                    if (selected) writeAutomationPlanLink(engine.vaultId, selected.planId);
                    onNavigate("automations");
                  })
                }
              />
            )}
            <IconButton ref={closeButton} label="关闭提醒" icon={X} disabled={busy} onClick={close} />
          </header>
          <div className="tasks-reminder-body" ref={scrollArea}>
            {!block && !plans.rows && <p role="status">正在读取提醒…</p>}
            {block ? (
              <p role="alert">
                {block}
                {plans.error && <Button onClick={() => void plans.reload()}>重新读取</Button>}
              </p>
            ) : !writable ? (
              <p role="status">当前任务或资料库只读。</p>
            ) : task.status === "completed" ? (
              <p role="status">已完成，后续提醒停止。</p>
            ) : has("createUser") === false ? (
              <p role="status">自动化计划能力受限。</p>
            ) : null}
            {mutation.message && <p role="alert">{mutation.message}</p>}
            {mutation.original && !mutation.busy ? (
              <Button
                disabled={busy || !writable}
                onClick={() =>
                  void submit(
                    mutation.original!.capability.slice("automations.plans.".length),
                    mutation.original!.input,
                  )
                }
              >
                核对原请求
              </Button>
            ) : remove ? (
              <div>
                <p>删除 {remove.scheduleSummary} 的提醒？</p>
                <Button ref={cancel} disabled={busy} onClick={() => back()}>
                  取消
                </Button>
                <Button
                  variant="danger"
                  disabled={busy || !can("delete")}
                  onClick={() => void submit("delete", { planId: remove.planId, expectedRevision: remove.revision })}
                >
                  确认删除
                </Button>
              </div>
            ) : draft ? (
              <div className="tasks-reminder-form">
                <WorkbenchTimeZoneStatus status={settings} />
                <DateTimeField
                  label="提醒时间"
                  showLabel
                  required
                  field={{ kind: "instant", value: pending?.scheduledFor ?? draft.at }}
                  timeZone={zone}
                  disabled={busy || !!pending || !zone}
                  onUnresolvedChange={setUnresolved}
                  onChange={(next) => {
                    if (next.kind === "instant") {
                      setExpired(false);
                      setDraft({ ...draft, at: next.value });
                      write.clearError();
                    }
                  }}
                />
                <Select
                  aria-label="重复规则"
                  value={draft.rule}
                  disabled={busy || !!pending}
                  onChange={(e) => setDraft({ ...draft, rule: e.target.value as Rule })}
                >
                  {Object.entries(labels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
                {conflict && (
                  <p role="alert">
                    {current ? "排期已变化：" + current.scheduleSummary : "计划已移除"}
                    {current && (
                      <Button onClick={() => setDraft({ ...draft, original: current })}>核对后保留我的修改</Button>
                    )}
                  </p>
                )}
                {draft.zone !== zone && <p role="alert">资料库时区已变化，请返回后重新核对。</p>}
                {!pending && dstLaterRepeat && (
                  <p role="alert">
                    重复提醒按该日历时刻的首次出现排期，夏令时重叠的较晚一次请选择「一次性」或改选其他时刻。
                  </p>
                )}
                {!pending && !once.error && draft.at && (expired || !futureReminderTime(draft.at)) && (
                  <p role="alert">请选择未来时刻。</p>
                )}
                {once.error && <p role="alert">{once.error}</p>}
                {pending && <p role="status">提醒保存结果尚待核对。</p>}
                <div className="tasks-plan-actions">
                  <Button ref={cancel} disabled={busy} onClick={() => back()}>
                    返回
                  </Button>
                  <Button
                    variant="primary"
                    disabled={busy || !writable || (!pending && !saveAllowed)}
                    onClick={() => void save()}
                  >
                    {pending ? "核对原提醒" : draft.original ? "应用更改" : "保存提醒"}
                  </Button>
                </div>
              </div>
            ) : (
              plans.rows && (
                <>
                  <div className="tasks-reminder-list" ref={list}>
                    {plans.rows.map((plan) => (
                      <ReminderRow
                        key={plan.planId}
                        plan={plan}
                        zone={zone}
                        busy={busy || !!pending}
                        can={can}
                        edit={edit}
                        remove={() => {
                          rememberScroll();
                          setRemove(plan);
                        }}
                        toggle={() => {
                          rememberScroll();
                          void submit(plan.intent === "enabled" ? "pause" : "resume", {
                            planId: plan.planId,
                            expectedRevision: plan.revision,
                          });
                        }}
                      />
                    ))}
                    {!plans.rows.length && <p>还没有提醒计划</p>}
                  </div>
                  {writable && (pending || can("createUser")) && (
                    <Button
                      data-add-reminder=""
                      icon={Plus}
                      disabled={busy}
                      onClick={() => edit({ rule: "once", at: pending?.scheduledFor ?? null, zone })}
                    >
                      {pending ? "核对原提醒" : "添加提醒"}
                    </Button>
                  )}
                </>
              )
            )}
          </div>
        </div>
      </AnchoredPopover>
    </>
  );
}

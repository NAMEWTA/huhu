import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { TASK_AUTOMATION_ACTIONS, futureReminderTime, type PlanSchedule, type TaskDto } from "@huhu/contracts";
import { ContentButton } from "@huhu/ui/controls";
import { isLaterDstOverlap } from "@huhu/contracts/vault-time";
import { AnchoredPopover, Button, IconButton, Select } from "@huhu/ui";
import { DateTimeField } from "@huhu/ui/date-controls";
import {
  useDiscoveredCapabilities,
  useEngine,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  type ModuleProps,
} from "@huhu/workbench";
import { usePlanSubmission } from "@huhu/workbench/automation-plan-fields";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Bell, ChevronRight, Plus, X } from "lucide-react";
import { useTaskPlanNavigation } from "./TaskPlanLink.js";
import { reminderWrite, type Reminder } from "./task-reminder-operations.js";
import { useReminders } from "./useReminders.js";
import { ReminderRow, labels, type Rule, type Draft } from "./TaskReminderRow.js";
type ReminderFocus = { planId: string; action: "edit" | "delete" | "switch" } | { action: "add" };
type ReminderRequest = NonNullable<ReturnType<typeof usePlanSubmission>["original"]>;

function ReminderRecovery({
  calendar,
  settings,
  disabled,
  retry,
}: {
  calendar: ReminderRequest["calendar"];
  settings: ReturnType<typeof useWorkbenchTimeZone>;
  disabled: boolean;
  retry(): void;
}) {
  const [review, setReview] = useState<"ready" | "confirm" | "cancelled">("ready");
  const { zone } = settings;
  const changed = calendar && zone && calendar.zone !== zone;
  return (
    <>
      {calendar && !zone && <WorkbenchTimeZoneStatus status={settings} />}
      {changed && (
        <p role="alert">
          原请求使用 {calendar.zone} 的 {calendar.time}。若尚未受理，核对时将按当前时区 {zone} 的 {calendar.time}{" "}
          排期。已受理的请求只会返回原结果。
        </p>
      )}
      {changed && review === "confirm" ? (
        <div className="tasks-plan-actions">
          <Button autoFocus onClick={() => setReview("cancelled")}>
            取消
          </Button>
          <Button disabled={disabled} onClick={retry}>
            确认按当前时区核对
          </Button>
        </div>
      ) : (
        <Button
          autoFocus={review === "cancelled"}
          disabled={disabled || (!!calendar && !zone)}
          onClick={() => (changed ? setReview("confirm") : retry())}
        >
          核对原请求
        </Button>
      )}
    </>
  );
}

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
  const caps = useDiscoveredCapabilities();
  const has = (op: string) => !caps.error && caps.data?.some((entry) => entry.name === "automations.plans." + op);
  const listed = has("list") === true;
  const plans = useReminders(task.id, listed);
  const settings = useWorkbenchTimeZone();
  const { zone } = settings;
  const write = useMemo(() => reminderWrite(engine, task.id), [engine, task.id]);
  const once = useSyncExternalStore(write.subscribe, write.snapshot);
  const mutation = usePlanSubmission("task-reminders:" + task.id);
  const pending = once.pending;
  const busy = once.busy || mutation.busy;
  const can = (op: string) =>
    listed &&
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
  // A form opened during settings refresh has no editable wall time yet.
  useLayoutEffect(() => {
    if (draft?.zone === null && zone) setDraft((current) => (current?.zone === null ? { ...current, zone } : current));
  }, [draft?.zone, zone]);
  const [remove, setRemove] = useState<Reminder | null>(null);
  const [expired, setExpired] = useState(false);
  const [unresolved, setUnresolved] = useState(false);

  // 权限变化不改变已发请求的归属。列表撤权时先结算草稿，等可读后再回查。
  const owner = useMemo(() => Symbol(), [engine, task.id]);
  const active = useRef<symbol | undefined>(undefined);
  const [readback, setReadback] = useState<{ owner: symbol; saved: boolean }>();
  useLayoutEffect(() => {
    active.current = owner;
    if (!listed) setRemove(null);
    return () => {
      active.current = undefined;
    };
  }, [owner, listed]);
  useLayoutEffect(() => {
    if (!listed || readback?.owner !== owner) return;
    setReadback(undefined);
    if (readback.saved) onSaved?.();
    void plans.reload();
  }, [listed, owner, readback, onSaved, plans.reload]);
  const original = mutation.original;
  const recoverOp = original?.capability.slice("automations.plans.".length);
  const canRecover = !busy && !!plans.rows && !!recoverOp && can(recoverOp);
  const block = caps.error?.message ?? (has("list") === false ? "自动化计划不可用" : plans.error);
  const count = block ? "暂不可用" : plans.rows ? plans.rows.length + " 个计划" : "正在读取…";
  const current = draft?.original && plans.rows?.find((row) => row.planId === draft.original?.planId);
  const conflict = draft?.original && plans.rows && current?.revision !== draft.original.revision;
  const draftLocked =
    busy ||
    !!pending ||
    !draft ||
    !plans.rows ||
    !zone ||
    zone !== draft.zone ||
    !can(draft.original ? "update" : "createUser");
  const dstLaterRepeat = !!draft && draft.rule !== "once" && isLaterDstOverlap(draft.at, draft.zone);
  const saveAllowed = !draftLocked && !unresolved && !dstLaterRepeat && futureReminderTime(draft.at) && !conflict;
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
  function settle(saved: boolean, target?: ReminderFocus) {
    if (active.current !== owner) return;
    if (saved || remove) back(target);
    setReadback({ owner, saved });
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
  async function submit(op: string, input: Record<string, unknown>, calendar?: ReminderRequest["calendar"]) {
    if (busy || !can(op) || !plans.rows) return;
    const target = mutationFocus(op, input);
    const result = await mutation.submit("automations.plans." + op, input, calendar);
    if (result?.outcome === "completed") settle(true, target);
    else if (result?.outcome === "not-accepted") settle(false);
  }
  async function save() {
    if (busy || !writable || !draft || (pending && !can("createUser"))) return;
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
      if (result) settle(true);
      return;
    }
    if (!saveAllowed || !draft.at || !zone) return;
    const trigger = reminderSchedule(draft.at, draft.rule, zone);
    const calendar = trigger.kind === "calendar" ? { zone, time: trigger.time } : undefined;
    if (draft.original) {
      await submit(
        "update",
        {
          planId: draft.original.planId,
          expectedRevision: draft.original.revision,
          patch: Object.fromEntries(Object.entries(trigger).map(([key, value]) => ["trigger." + key, value])),
        },
        calendar,
      );
    } else
      await submit(
        "createUser",
        {
          actionId: TASK_AUTOMATION_ACTIONS.reminder,
          target: { kind: "task", id: task.id },
          intent: "enabled",
          params: {},
          trigger,
        },
        calendar,
      );
  }
  function close() {
    if (!busy) {
      setOpen(false);
      back();
      scroll.current = 0;
      setFocusTarget(null);
    }
  }
  const selected = listed ? (draft?.original ? current : plans.rows?.[0]) : undefined;
  const openPlan = useTaskPlanNavigation(task.id, selected, onNavigate);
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
            {openPlan && <IconButton label="在自动化中查看" icon={ArrowUpRight} onClick={openPlan} />}
            <IconButton ref={closeButton} label="关闭提醒" icon={X} disabled={busy} onClick={close} />
          </header>
          <div className="tasks-reminder-body" ref={scrollArea}>
            {!block && !plans.rows && <p role="status">正在读取提醒…</p>}
            {block ? (
              <p role="alert">
                {block}
                {listed && plans.error && <Button onClick={() => void plans.reload()}>重新读取</Button>}
              </p>
            ) : !writable ? (
              <p role="status">当前任务或资料库只读。</p>
            ) : task.status === "completed" ? (
              <p role="status">已完成，后续提醒停止。</p>
            ) : has("createUser") === false ? (
              <p role="status">自动化计划能力受限。</p>
            ) : null}
            {listed && mutation.message && <p role="alert">{mutation.message}</p>}
            {!listed ? null : original && recoverOp && !mutation.busy ? (
              <ReminderRecovery
                key={JSON.stringify([original.input.intentId, original.calendar && zone, canRecover, open])}
                calendar={original.calendar}
                settings={settings}
                disabled={!canRecover}
                retry={() => void submit(recoverOp, original.input)}
              />
            ) : remove ? (
              <div>
                <p>删除 {remove.scheduleSummary} 的提醒？</p>
                <Button ref={cancel} disabled={busy} onClick={() => back()}>
                  取消
                </Button>
                <Button
                  variant="danger"
                  disabled={busy || !plans.rows || !can("delete")}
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
                  timeZone={draft.zone}
                  disabled={draftLocked}
                  onUnresolvedChange={setUnresolved}
                  onChange={(next) => {
                    if (!draftLocked && next.kind === "instant") {
                      setExpired(false);
                      setDraft({ ...draft, at: next.value });
                      write.clearError();
                    }
                  }}
                />
                <Select
                  aria-label="重复规则"
                  value={draft.rule}
                  disabled={draftLocked}
                  onChange={(e) => {
                    if (!draftLocked) setDraft({ ...draft, rule: e.target.value as Rule });
                  }}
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
                      <Button disabled={draftLocked} onClick={() => setDraft({ ...draft, original: current })}>
                        核对后保留我的修改
                      </Button>
                    )}
                  </p>
                )}
                {zone && draft.zone !== zone && (
                  <p role="alert">资料库时区已变化。恢复原时区后可继续编辑，或返回列表重新填写。</p>
                )}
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
                    disabled={busy || (pending ? !can("createUser") : !saveAllowed)}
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

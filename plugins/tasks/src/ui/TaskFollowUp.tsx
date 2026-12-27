import { TASK_AUTOMATION_ACTIONS, type PlanListPageSchema, type TaskDto } from "@huhu/contracts";
import { Button } from "@huhu/ui/controls";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, Dialog, FormDialog } from "@huhu/ui";
import { ScheduledInstantField } from "@huhu/ui/date-controls";
import {
  useDraftDismissal,
  useCapability,
  useHasCapability,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  type ModuleProps,
} from "@huhu/workbench";
import { usePlanSubmission, type AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import { useState, type FormEvent } from "react";
import { TaskPlanLink } from "./TaskPlanLink.js";

type Page = typeof PlanListPageSchema._output;
type Props = { task: TaskDto; onNavigate: ModuleProps["onNavigate"] };
const actionId = TASK_AUTOMATION_ACTIONS.followUp;
const rowStates = { scheduled: "待触发", paused: "已暂停", finished: "已结束", blocked: "受阻", retired: "已取消" };

export function TaskFollowUp({ task, onNavigate }: Props) {
  const canRead = useHasCapability("automations.plans.list");
  const canCreate = useHasCapability("automations.plans.createUser");
  const [cursors, setCursors] = useState<string[]>([]);
  const target = { kind: "task", id: task.id };
  const plans = useCapability<Page>(
    "automations.plans.list",
    {
      limit: 20,
      actionId,
      sourcePlugin: "tasks",
      sourceObject: target,
      ...(cursors.length > 0 && { cursor: cursors.at(-1) }),
    },
    { enabled: canRead },
  );
  const [create, setCreate] = useState(false);
  const [notice, setNotice] = useState("");
  const write = usePlanSubmission("task-follow-up-create:" + task.id);
  const settings = useWorkbenchTimeZone();
  const writable = !task.readOnly && task.status !== "completed";
  return (
    <section className="tasks-detail-subsection" aria-label="一次性跟进">
      <h3>一次性跟进</h3>
      {!canRead && <p role="status">当前无法读取跟进计划。</p>}
      {plans.error && (
        <p role="alert">
          {plans.error.message} <Button onClick={() => void plans.refetch()}>重读跟进计划</Button>
        </p>
      )}
      {plans.data?.plans.map((plan) => (
        <FollowUpRow
          key={plan.planId}
          plan={plan}
          task={task}
          onNavigate={canRead && !plans.error ? onNavigate : undefined}
          changed={plans.refetch}
          notify={setNotice}
        />
      ))}
      <div className="tasks-plan-actions">
        {!!cursors.length && <Button onClick={() => setCursors(cursors.slice(0, -1))}>上一页跟进</Button>}
        {plans.data?.nextCursor && (
          <Button onClick={() => setCursors([...cursors, plans.data!.nextCursor!])}>下一页跟进</Button>
        )}
        {writable && canCreate && plans.data && (
          <Button onClick={() => setCreate(true)}>{write.original ? "核对原跟进请求" : "安排一次性跟进"}</Button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {create && (
        <FollowUpEditor
          open
          settings={settings}
          title={task.title}
          initial={Date.now() + 3600000}
          busy={write.busy}
          pending={!!write.original}
          error={write.message}
          onClose={() => {
            if (!write.busy) setCreate(false);
          }}
          onSave={async (at) => {
            if (!writable || !canCreate) return;
            const result = await write.submit("automations.plans.createUser", {
              actionId,
              target,
              intent: "enabled",
              params: {},
              trigger: { kind: "once", at },
            });
            if (result?.outcome === "completed") {
              setCreate(false);
              setNotice("一次性跟进已保存。");
              setCursors([]);
              await plans.refetch();
            }
          }}
        />
      )}
    </section>
  );
}

function FollowUpRow({
  plan,
  task,
  onNavigate,
  changed,
  notify,
}: Props & { notify(text: string): void; plan: Page["plans"][number]; changed(): Promise<unknown> }) {
  const detail = useCapability<AutomationPlanDetail | null>("automations.plans.read", { planId: plan.planId });
  const settings = useWorkbenchTimeZone();
  const write = usePlanSubmission("task-follow-up:" + plan.planId);
  const [editor, setEditor] = useState<{ mode: "edit" | "cancel"; revision: string; at: string | number }>();
  const [notice, setNotice] = useState("");
  const writable = !task.readOnly && plan.state !== "retired";
  const policy = detail.data?.policy;
  const current = policy?.fieldValues["trigger.at"]?.safeValue ?? plan.nextAt;
  const open = (mode: "edit" | "cancel") => {
    if (detail.data)
      setEditor({
        mode,
        revision: detail.data.revision,
        at: typeof current === "string" ? current : Date.now() + 3600000,
      });
  };
  async function save(at?: string) {
    if (
      !writable ||
      !editor ||
      (!at && !policy?.allowedOperations.includes("delete")) ||
      (at && !policy?.allowedOperations.includes("update"))
    )
      return;
    const result = await write.submit(at ? "automations.plans.update" : "automations.plans.delete", {
      planId: plan.planId,
      expectedRevision: editor.revision,
      ...(at && { patch: { "trigger.at": at } }),
    });
    if (result) {
      await detail.refetch();
      await changed();
    }
    if (result?.outcome === "completed") {
      setEditor(undefined);
      notify(at ? "一次性跟进已保存。" : "一次性跟进已取消。");
    } else if (result?.outcome === "not-accepted" && result.error.kind === "revision-conflict") {
      setNotice("计划修订已变化，请核对当前时间。");
    }
  }
  return (
    <div data-plan-id={plan.planId}>
      <p>
        {typeof current === "string" && (
          <time dateTime={current}>{formatVaultInstant(current, settings.lastKnownZone)}</time>
        )}{" "}
        · {rowStates[plan.state]}
      </p>
      {detail.error && <p role="alert">{detail.error.message}</p>}
      {notice && <p role="status">{notice}</p>}
      <TaskPlanLink taskId={task.id} plan={plan} onNavigate={onNavigate} label="管理原跟进计划" />
      {writable &&
        task.status !== "completed" &&
        policy?.editableFields.some((f) => f.path === "trigger.at") &&
        policy.allowedOperations.includes("update") && <Button onClick={() => open("edit")}>改期</Button>}
      {writable && policy?.allowedOperations.includes("delete") && (
        <Button onClick={() => open("cancel")}>取消跟进</Button>
      )}
      {editor?.mode === "edit" && (
        <FollowUpEditor
          open
          settings={settings}
          title={task.title}
          conflict={detail.data && detail.data.revision !== editor.revision ? String(current ?? "未知") : undefined}
          onRebase={() => detail.data && setEditor({ ...editor, revision: detail.data.revision })}
          initial={editor.at}
          busy={write.busy}
          pending={!!write.original}
          error={write.message}
          onClose={() => {
            if (!write.busy && !write.original) setEditor(undefined);
          }}
          onSave={(at) => void save(at)}
        />
      )}
      <DialogPresence>
        {(presentation) =>
          editor?.mode === "cancel" && (
            <Dialog
              {...presentation}
              title="取消一次性跟进"
              busy={write.busy}
              onClose={() => {
                if (!write.busy && !write.original) setEditor(undefined);
              }}
              error={write.message}
              actions={
                <>
                  <Button disabled={write.busy || !!write.original} onClick={() => setEditor(undefined)}>
                    保留跟进
                  </Button>
                  <Button disabled={write.busy} variant="danger" onClick={() => void save()}>
                    {write.original ? "核对原取消请求" : "确认取消"}
                  </Button>
                </>
              }
            >
              <p>取消「{task.title}」的这次跟进。</p>
            </Dialog>
          )
        }
      </DialogPresence>
    </div>
  );
}

function FollowUpEditor({
  open,
  settings,
  title,
  initial,
  busy,
  error,
  onClose,
  onSave,
  pending,
  conflict,
  onRebase,
}: {
  open: boolean;
  settings: ReturnType<typeof useWorkbenchTimeZone>;
  title: string;
  initial: string | number;
  busy: boolean;
  error: string;
  onClose(): void;
  pending: boolean;
  conflict?: string | undefined;
  onRebase?(): void;
  onSave(instant: string): void;
}) {
  const [instant, setInstant] = useState<string | null>(() =>
    typeof initial === "number" ? new Date(Math.floor(initial / 60_000) * 60_000).toISOString() : initial,
  );
  const [invalid, setInvalid] = useState("");
  const { zone: timeZone } = settings;
  const zoneValid = timeZone !== null;
  const [dirty, setDirty] = useState(false);
  const { dismiss, confirmation } = useDraftDismissal({
    dirty,
    locked: busy || pending,
    saving: busy,
    close: onClose,
    registerLeaveGuard: undefined,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || (!pending && (!zoneValid || !!conflict))) return;
    if (!instant || (!pending && Date.parse(instant) <= Date.now())) {
      setInvalid("请选择晚于当前时间的跟进时点。");
      return;
    }
    onSave(instant);
  }

  return (
    <>
      <FormDialog
        open={open}
        title="一次性跟进"
        onClose={dismiss}
        error={error}
        onSubmit={submit}
        main={
          <>
            <h3>做什么</h3>
            <p>跟进任务「{title}」。任务关闭时跳过。</p>
          </>
        }
        aside={
          <>
            <h3>何时</h3>
            {conflict && (
              <p role="status">
                计划已变化，当前时间为 {conflict}。<Button onClick={onRebase}>按当前修订继续编辑</Button>
              </p>
            )}
            <WorkbenchTimeZoneStatus status={settings} />
            <ScheduledInstantField
              label="跟进时间"
              disabled={busy || pending}
              value={instant}
              timeZone={timeZone}
              error={invalid}
              onChange={(next) => {
                setDirty(true);
                setInstant(next);
                setInvalid("");
              }}
            />
          </>
        }
        actions={(formId) => (
          <>
            <Button disabled={busy || pending} onClick={dismiss}>
              取消
            </Button>
            <Button
              variant="primary"
              type="submit"
              form={formId}
              disabled={busy || (!pending && (!zoneValid || !!conflict))}
              loading={busy}
            >
              {pending ? "核对原跟进请求" : "保存跟进"}
            </Button>
          </>
        )}
      />
      {confirmation}
    </>
  );
}

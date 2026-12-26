import {
  DOMAIN_AUTOMATION_ACTIONS,
  type AutomationPlanSummarySchema,
  type Effect,
  type OccurrenceDetailSchema,
  type TaskDispatchView,
} from "@huhu/contracts";
import { Button, Badge } from "@huhu/ui";
import {
  requestOpenAgentSession,
  requestOpenMailDelivery,
  requestOpenTask,
  createPlanIntentId,
  useWorkbenchTimeZone,
  useCapability,
  useEngine,
  useHasCapability,
  type ModuleProps,
} from "@huhu/workbench";
import { useRef, useState } from "react";
import type { z } from "zod";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { isConsolidation, KnowledgeReceipt } from "./KnowledgeReceipt.js";
import { t } from "./i18n.js";

const statusReasons = new Map<string, string>([
  ...Object.entries(t.reasons).map(([key, label]): [string, string] => [key, label]),
  ["partial-delivery", "部分操作未送达，请核对下方回执。"],
  ["knowledge-cancelled", "知识任务已取消"],
  ["knowledge-unavailable", "知识任务当前不可执行"],
  ["plan-unavailable", "原计划已不可用"],
  ["schedule-revoked", "计划执行资格已变化"],
  ["outside-schedule-window", "已错过排期窗口"],
  ["catch-up-coalesced", "补跑已合并"],
  ["overlap", "上一轮仍在处理"],
  ["plugin-disabled", "来源插件已停用"],
  ["credentials-unavailable", "凭据不可用"],
  ["target-unavailable", "原目标不可用"],
]);

export const occurrenceStateLabel = {
  waiting: "等待受理",
  running: "运行中",
  completed: "已完成",
  "no-change": "无变化",
  skipped: "已跳过",
  missed: "已错过",
  cancelled: "已取消",
  failed: "失败",
  unknown: "待核实",
};
const effects = { accepted: "已受理", completed: "已完成", partial: "部分完成", failed: "失败", unknown: "待核实" };

export function OccurrenceDetail({
  id,
  expectedPlanId,
  onOpenPlan,
  onNavigate,
}: {
  id: string;
  expectedPlanId?: string;
  onOpenPlan?(): void;
  onNavigate: ModuleProps["onNavigate"];
}) {
  const engine = useEngine();
  const query = useCapability<z.infer<typeof OccurrenceDetailSchema> | null>("automations.plans.readOccurrence", {
    occurrenceId: id,
  });
  const data = query.data;
  const { zone } = useWorkbenchTimeZone();
  const matches =
    data?.occurrence.occurrenceId === id && (!expectedPlanId || data.occurrence.plan.planId === expectedPlanId);
  const planId = matches ? data?.occurrence.plan.planId : undefined;
  const plan = useCapability<z.infer<typeof AutomationPlanSummarySchema> | null>(
    "automations.plans.read",
    { planId },
    { enabled: !!planId },
  );
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  const granted = useHasCapability("automations.plans.recoverEffect");
  const reminderActions: readonly string[] = [
    DOMAIN_AUTOMATION_ACTIONS.reminder,
    DOMAIN_AUTOMATION_ACTIONS.focus,
    DOMAIN_AUTOMATION_ACTIONS.taskObserve,
    DOMAIN_AUTOMATION_ACTIONS.homecliObserve,
  ];
  const currentPlan = !plan.error && plan.data?.planId === planId ? plan.data : null;
  const available = currentPlan && currentPlan.state !== "retired";
  const canRecover =
    granted &&
    !vault.error &&
    vault.data?.readOnly === false &&
    available &&
    currentPlan.availability.state === "ready" &&
    reminderActions.includes(currentPlan.actionId);
  if (query.error)
    return (
      <p role="alert">
        {query.error.message} <Button onClick={() => void query.refetch()}>重新读取</Button>
      </p>
    );
  if (!data || !matches)
    return <p role="status">{query.isPending ? "正在读取触发记录…" : "原触发记录已移除或不可访问。"}</p>;
  const row = data.occurrence;
  const consolidation = currentPlan && isConsolidation(currentPlan);
  const related = data.effects.filter((effect) => effect.occurrenceId === id);
  const reason = row.reason && statusReasons.get(row.reason);
  const failed = related.filter(({ state }) => state === "failed" || state === "partial");
  const unknown = related.filter(({ state }) => state === "unknown");
  const delivered = related.some(({ state, domainRef }) => state === "completed" && domainRef?.kind === "notification");
  const summary = failed.length
    ? `${failed.length} 项操作未完成`
    : unknown.length
      ? `${unknown.length} 项操作待核实`
      : delivered
        ? "通知已送达"
        : occurrenceStateLabel[row.state];
  return (
    <section
      className="automations-occurrence"
      data-testid="occurrence-detail"
      data-occurrence-id={row.occurrenceId}
      data-plan-id={row.plan.planId}
      data-operation-ref={row.operationRef}
    >
      <h3>{row.planTitle ?? "未记录历史计划名"}</h3>
      {currentPlan?.title && currentPlan.title !== row.planTitle && <p>当前计划：{currentPlan.title}</p>}
      {!available && !plan.isPending && <p>来源计划已移除或不可访问，仍可查看本次记录。</p>}
      <p role="status">
        {row.timing.trigger === "manual" ? "手动触发 · 立即运行" : "按排期触发"} ·{" "}
        <Badge
          tone={
            row.state === "failed" || failed.length || unknown.length
              ? "warning"
              : row.state === "completed"
                ? "success"
                : "neutral"
          }
        >
          {summary}
        </Badge>
      </p>
      {reason && <p>{reason}</p>}
      {!reason && row.state === "failed" && <p>运行失败，请核对本次操作回执后再处理。</p>}
      {!reason && row.state === "skipped" && <p>本次未执行，请核对来源与触发条件。</p>}
      {(row.state === "unknown" || unknown.length > 0) && <p>请先核实本次结果，避免重复执行。</p>}
      <dl className="automations-facts">
        {row.timing.trigger === "scheduled" && (
          <>
            <dt>原定时间</dt>
            <dd>
              <time dateTime={row.timing.scheduledFor}>{formatVaultInstant(row.timing.scheduledFor, zone)}</time>
            </dd>
          </>
        )}
        <dt>实际开始</dt>
        <dd>
          {row.actualAt ? (
            <time dateTime={row.actualAt}>{formatVaultInstant(row.actualAt, zone)}</time>
          ) : (
            "暂无开始记录"
          )}
        </dd>
      </dl>
      <section aria-label="运行结果与操作回执">
        <h3>运行结果与操作回执</h3>
        {consolidation && (
          <KnowledgeReceipt planId={row.plan.planId} occurrenceId={row.occurrenceId} state={row.state} />
        )}
        <p>
          {{ claimed: "已登记", dispatched: "已派发", acknowledged: "已收到回执" }[row.phase]} · {related.length}{" "}
          条操作回执
        </p>
        {[...failed, ...unknown, ...related.filter(({ state }) => state === "completed" || state === "accepted")].map(
          (effect) => (
            <article className="automations-receipt" key={effect.effectId} data-effect-id={effect.effectId}>
              <h4>{consolidation && effect.state === "completed" ? "检查已结束" : effects[effect.state]}</h4>
              <p>{effect.safeSummary}</p>
              {effect.domainRef?.kind === "homecli-session" && onNavigate && (
                <SessionEffect id={effect.domainRef.id} navigate={onNavigate} />
              )}
              {effect.domainRef?.kind === "mail-outbox" && onNavigate && (
                <Button
                  onClick={() => {
                    requestOpenMailDelivery({ vaultId: engine.vaultId, operationId: effect.domainRef!.id });
                    onNavigate("mail");
                  }}
                >
                  查看原投递记录
                </Button>
              )}
              {canRecover &&
                ((effect.domainRef?.kind === "task" && (effect.state === "failed" || effect.state === "unknown")) ||
                  (effect.domainRef?.kind === "notification" && effect.state === "unknown")) && (
                  <EffectRecovery planId={row.plan.planId} effect={effect} refresh={query.refetch} />
                )}
              {effect.domainRef?.kind === "task" && onNavigate && (
                <TaskResult id={effect.domainRef.id} navigate={onNavigate} direct />
              )}
              {effect.domainRef?.kind === "task-automation" && (
                <TaskEffect operationRef={effect.domainRef.id} onNavigate={onNavigate} />
              )}
            </article>
          ),
        )}
      </section>
      <Button onClick={() => void query.refetch()}>重新读取触发记录</Button>
      {available && onOpenPlan && <Button onClick={onOpenPlan}>打开原计划</Button>}
    </section>
  );
}
function TaskEffect({ operationRef, onNavigate }: { operationRef: string; onNavigate: ModuleProps["onNavigate"] }) {
  const allowed = useHasCapability("tasks.automation.receipt");
  const receipt = useCapability<{ createdTaskId: string | null; executions: { receipt: TaskDispatchView }[] } | null>(
    "tasks.automation.receipt",
    { operationRef },
    { enabled: allowed },
  );
  if (!allowed) return <p role="status">原任务不可访问。</p>;
  if (receipt.error) return <p role="alert">{receipt.error.message}</p>;
  const ids = new Set([receipt.data?.createdTaskId, ...(receipt.data?.executions.map((r) => r.receipt.taskId) ?? [])]);
  return <>{[...ids].map((id) => id && onNavigate && <TaskResult key={id} id={id} navigate={onNavigate} />)}</>;
}

function TaskResult({
  id,
  navigate,
  direct,
}: {
  id: string;
  navigate: NonNullable<ModuleProps["onNavigate"]>;
  direct?: boolean;
}) {
  const allowed = useHasCapability("tasks.read");
  const task = useCapability<{ id: string; title: string }>("tasks.read", { id }, { enabled: allowed });
  if (!allowed || task.error || task.data?.id !== id)
    return <p role="status">{allowed && task.isPending ? "正在读取原任务…" : "原任务不可访问。"}</p>;
  return (
    <Button
      onClick={() => {
        requestOpenTask(id);
        navigate("tasks");
      }}
    >
      {direct ? "打开原任务" : "查看任务 " + task.data.title}
    </Button>
  );
}

function EffectRecovery({ planId, effect, refresh }: { planId: string; effect: Effect; refresh(): Promise<unknown> }) {
  const engine = useEngine();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef<string | null>(null);
  const running = useRef(false);
  async function recover() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    const key = (pending.current ??= createPlanIntentId());
    try {
      const detail = await engine.call<z.infer<typeof OccurrenceDetailSchema>>(
        "automations.plans.recoverEffect",
        { planId, occurrenceId: effect.occurrenceId, effectId: effect.effectId },
        { write: true, idempotencyKey: key },
      );
      pending.current = null;
      const current =
        detail.occurrence.plan.planId === planId && detail.occurrence.occurrenceId === effect.occurrenceId
          ? detail.effects.find(
              (item) => item.occurrenceId === effect.occurrenceId && item.effectId === effect.effectId,
            )
          : undefined;
      setMessage(current ? "原效果：" + effects[current.state] : "未找到原效果。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暂时无法核实原效果。");
    } finally {
      try {
        await refresh();
      } finally {
        running.current = false;
        setBusy(false);
      }
    }
  }
  return (
    <>
      <Button disabled={busy} onClick={() => void recover()}>
        {effect.state === "unknown" ? "核实该效果" : "重试该效果"}
      </Button>
      {message && <p role="status">{message}</p>}
    </>
  );
}

function SessionEffect({ id, navigate }: { id: string; navigate: NonNullable<ModuleProps["onNavigate"]> }) {
  const engine = useEngine();
  const allowed = useHasCapability("homecli.sessions.list");
  const sessions = useCapability<{ id: string; spaceId: string }[]>("homecli.sessions.list", {}, { enabled: allowed });
  const session = allowed && !sessions.error && sessions.data?.find((s) => s.id === id);
  return session ? (
    <Button
      onClick={() => {
        requestOpenAgentSession({ vaultId: engine.vaultId, sessionId: id, spaceId: session.spaceId });
        navigate("homecli");
      }}
    >
      打开原会话
    </Button>
  ) : (
    <p role="status">{allowed && sessions.isPending ? "正在读取原会话…" : "原会话已不可用。"}</p>
  );
}

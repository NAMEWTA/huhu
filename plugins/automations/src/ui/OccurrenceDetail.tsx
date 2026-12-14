import { DOMAIN_AUTOMATION_ACTIONS, type AutomationPlanSummarySchema, type Effect, type OccurrenceDetailSchema, type TaskDispatchView } from "@huhu/contracts";
import { Button, DisclosureSummary } from "@huhu/ui";
import { requestOpenAgentSession, requestOpenMailDelivery, requestOpenTask, createPlanIntentId, useWorkbenchTimeZone, useCapability, useEngine, useHasCapability, type ModuleProps } from "@huhu/workbench";
import { useRef, useState } from "react";
import type { z } from "zod";
import { formatMoment } from "../shared/schedule-summary.js";
import { isConsolidation, KnowledgeReceipt } from "./KnowledgeReceipt.js";
import { t } from "./i18n.js";

const statusReasons = new Map<string, string>([
  ...Object.entries(t.reasons).map(([key, label]): [string, string] => [key, label]),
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

export const occurrenceStateLabel = { waiting: "等待受理", running: "运行中", completed: "已完成", "no-change": "无变化", skipped: "已跳过", missed: "已错过", cancelled: "已取消", failed: "失败", unknown: "待核实" };
const effects = { accepted: "已受理", completed: "已完成", partial: "部分完成", failed: "失败", unknown: "待核实" };

export function OccurrenceDetail({ id, expectedPlanId, onOpenPlan, onNavigate }: { id: string; expectedPlanId?: string; onOpenPlan?(): void; onNavigate: ModuleProps["onNavigate"] }) {
  const engine = useEngine();
  const receipt = useRef<HTMLDetailsElement>(null);
  const query = useCapability<z.infer<typeof OccurrenceDetailSchema> | null>("automations.plans.readOccurrence", { occurrenceId: id });
  const data = query.data;
  const { zone } = useWorkbenchTimeZone();
  const matches = data?.occurrence.occurrenceId === id && (!expectedPlanId || data.occurrence.plan.planId === expectedPlanId);
  const planId = matches ? data?.occurrence.plan.planId : undefined;
  const plan = useCapability<Pick<z.infer<typeof AutomationPlanSummarySchema>, "actionId" | "title" | "planId" | "target"> | null>("automations.plans.read", { planId }, { enabled: !!planId });
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const granted = useHasCapability("automations.plans.recoverEffect");
  const reminderActions: readonly string[] = [DOMAIN_AUTOMATION_ACTIONS.reminder, DOMAIN_AUTOMATION_ACTIONS.focus, DOMAIN_AUTOMATION_ACTIONS.taskObserve, DOMAIN_AUTOMATION_ACTIONS.homecliObserve];
  const currentPlan = !plan.error && plan.data?.planId === planId ? plan.data : null;
  const canRecover = granted && vault.data?.readOnly === false && !!currentPlan && reminderActions.includes(currentPlan.actionId);
  if (query.error)
    return (
      <p role="alert">
        {query.error.message} <Button onClick={() => void query.refetch()}>重新读取</Button>
      </p>
    );
  if (!data || !matches) return <p role="status">{query.isPending ? "正在读取触发记录…" : "原触发记录已移除或不可访问。"}</p>;
  const row = data.occurrence;
  const consolidation = currentPlan && isConsolidation(currentPlan);
  const related = data.effects.filter((effect) => effect.occurrenceId === id);
  const reason = row.reason && statusReasons.get(row.reason);
  return (
    <section className="automations-occurrence" data-testid="occurrence-detail" data-occurrence-id={row.occurrenceId} data-plan-id={row.plan.planId} data-operation-ref={row.operationRef}>
      <h3>{currentPlan?.title ?? (plan.isPending ? "正在读取计划…" : "原计划不可访问")}</h3>
      <p role="status">
        {row.timing.trigger === "manual" ? "手动触发 · 立即运行" : "按排期触发"} · {consolidation ? "整理检查" : occurrenceStateLabel[row.state]}
      </p>
      {reason && <p>{reason}</p>}
      {!reason && row.state === "failed" && <p>运行失败，请核对本次操作回执后再处理。</p>}
      <dl className="automations-facts">
        <dt>计划 ID</dt>
        <dd>{row.plan.planId}</dd>
        <dt>发生 ID</dt>
        <dd>{row.occurrenceId}</dd>
        <dt>计划修订</dt>
        <dd>{row.plan.revision}</dd>
        {row.timing.trigger === "scheduled" && (
          <>
            <dt>原定时间</dt>
            <dd>
              <time dateTime={row.timing.scheduledFor}>{formatMoment(row.timing.scheduledFor, zone)}</time>
            </dd>
          </>
        )}
        <dt>实际开始</dt>
        <dd>{row.actualAt ? <time dateTime={row.actualAt}>{formatMoment(row.actualAt, zone)}</time> : "暂无开始记录"}</dd>
        <dt>执行时区</dt>
        <dd>{row.effectiveZone}</dd>
      </dl>
      <Button
        variant="ghost"
        onClick={() => {
          if (!receipt.current) return;
          receipt.current.open = true;
          receipt.current.querySelector("summary")?.focus();
          receipt.current.scrollIntoView?.({ block: "nearest" });
        }}
      >
        查看运行结果
      </Button>
      <details open ref={receipt}>
        <DisclosureSummary>运行结果与操作回执</DisclosureSummary>
        {consolidation && <KnowledgeReceipt planId={row.plan.planId} occurrenceId={row.occurrenceId} state={row.state} />}
        <p>
          {{ claimed: "已登记", dispatched: "已派发", acknowledged: "已收到回执" }[row.phase]}
          {row.reason && row.state === "failed" && " · 可查看下方回执"}
        </p>
        {related.map((effect) => (
          <article key={effect.effectId} data-effect-id={effect.effectId}>
            <h4>{consolidation && effect.state === "completed" ? "检查已结束" : effects[effect.state]}</h4>
            <p>{effect.safeSummary}</p>
            {effect.domainRef?.kind === "homecli-session" && onNavigate && <SessionEffect id={effect.domainRef.id} navigate={onNavigate} />}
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
            {canRecover && ((effect.domainRef?.kind === "task" && (effect.state === "failed" || effect.state === "unknown")) || (effect.domainRef?.kind === "notification" && effect.state === "unknown")) && (
              <EffectRecovery planId={row.plan.planId} effect={effect} refresh={query.refetch} />
            )}
            {effect.domainRef?.kind === "task" && onNavigate && (
              <Button
                onClick={() => {
                  requestOpenTask(effect.domainRef!.id);
                  onNavigate("tasks");
                }}
              >
                打开原任务
              </Button>
            )}
            {effect.domainRef?.kind === "task-automation" && <TaskEffect operationRef={effect.domainRef.id} onNavigate={onNavigate} />}
          </article>
        ))}
        {!related.length && <p>尚无领域回执。</p>}
      </details>
      <Button onClick={() => void query.refetch()}>重新读取触发记录</Button>
      {onOpenPlan && <Button onClick={onOpenPlan}>打开原计划</Button>}
    </section>
  );
}
function TaskEffect({ operationRef, onNavigate }: { operationRef: string; onNavigate: ModuleProps["onNavigate"] }) {
  const receipt = useCapability<{ createdTaskId: string | null; executions: { receipt: TaskDispatchView }[] } | null>("tasks.automation.receipt", { operationRef });
  if (receipt.error) return <p role="alert">{receipt.error.message}</p>;
  const ids = new Set([receipt.data?.createdTaskId, ...(receipt.data?.executions.map((r) => r.receipt.taskId) ?? [])]);
  return <>{[...ids].map((id) => id && onNavigate && <TaskResult key={id} id={id} navigate={onNavigate} />)}</>;
}

function TaskResult({ id, navigate }: { id: string; navigate: NonNullable<ModuleProps["onNavigate"]> }) {
  const task = useCapability<{ title: string }>("tasks.read", { id });
  if (!task.data) return <p role="status">{task.isPending ? "正在读取原任务…" : "原任务不可访问。"}</p>;
  return (
    <Button
      onClick={() => {
        requestOpenTask(id);
        navigate("tasks");
      }}
    >
      查看任务 {task.data.title}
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
      const detail = await engine.call<z.infer<typeof OccurrenceDetailSchema>>("automations.plans.recoverEffect", { planId, occurrenceId: effect.occurrenceId, effectId: effect.effectId }, { write: true, idempotencyKey: key });
      pending.current = null;
      const current =
        detail.occurrence.plan.planId === planId && detail.occurrence.occurrenceId === effect.occurrenceId ? detail.effects.find((item) => item.occurrenceId === effect.occurrenceId && item.effectId === effect.effectId) : undefined;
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
  const sessions = useCapability<{ id: string; spaceId: string }[]>("homecli.sessions.list");
  const session = sessions.data?.find((s) => s.id === id);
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
    <p role="status">{sessions.error?.message ?? (sessions.isPending ? "正在读取原会话…" : "原会话已不可用。")}</p>
  );
}

import {
  DOMAIN_AUTOMATION_ACTIONS,
  type AutomationPlanSummarySchema,
  type KnowledgeCapabilityOutput,
  type Occurrence,
} from "@huhu/contracts";
import { Button, controlMotion } from "@huhu/ui";
import { useCapability, useHasCapability, useWorkbenchTimeZone } from "@huhu/workbench";
import { useEffect, useRef } from "react";
import type { z } from "zod";
import { formatVaultInstant } from "@huhu/contracts/vault-time";

type Job = KnowledgeCapabilityOutput<"knowledge.jobs.read">;
type Summary = z.infer<typeof AutomationPlanSummarySchema>;
type Change = NonNullable<Job["maintenance"]>["changes"][number]["kind"];

export function isConsolidation(plan: Pick<Summary, "actionId" | "target">) {
  return (
    plan.actionId === DOMAIN_AUTOMATION_ACTIONS.knowledge &&
    plan.target.kind === "knowledge-stage" &&
    plan.target.id === "consolidate"
  );
}

const changes: Record<Change, string> = {
  merged: "合并",
  replacement: "替换",
  disputed: "争议",
  retracted: "撤回",
  promoted: "提升",
  demoted: "降级",
  skill: "技能",
  skipped: "跳过",
};
const reasons = new Map([
  ["waiting-time", "未满 24 小时"],
  ["waiting-sessions", "未满 5 条独立会话"],
  ["waiting-retry", "等待重试"],
  ["no-material", "暂无材料"],
  ["budget", "可用模型预算不足"],
  ["daily-budget", "今日整理预算已用完"],
  ["schema", "模型返回格式无效"],
  ["finish", "模型返回不完整"],
  ["fence-changed", "处理期间来源或授权发生变化"],
  ["invalid-source-or-publication", "来源或发布记录无法核验"],
  ["lease-exhausted", "处理租约已多次过期"],
  ["MODEL_UNAVAILABLE", "知识模型不可用"],
  ["model-unconfigured", "尚未配置知识模型"],
  ["scheduler-unavailable", "调度服务不可用"],
  ["plan-unavailable", "计划不可用"],
  ["stage-unavailable", "整理阶段不可用"],
]);

export function consolidationResult(job: Job, planId: string, occurrenceId: string, state: Occurrence["state"]) {
  if (
    job.planId !== planId ||
    job.jobId !== occurrenceId ||
    job.occurrenceId !== occurrenceId ||
    job.stage !== "consolidate"
  )
    return null;
  const work = job.maintenance;
  const reason = work?.reason ?? job.reason;
  const explanation = reason && reasons.get(reason);
  const labels = {
    pending: "等待整理",
    running: "整理中",
    committed: "整理已提交",
    "no-op": "无变化",
    retry: "整理失败，可重试",
    "dead-letter": "整理失败，已停止重试",
    blocked: "整理受阻",
    cancelled: "已取消整理",
  };
  let label = labels[job.state];
  if (state === "cancelled") label = labels.cancelled;
  else if (state === "missed" || state === "skipped") label = "未执行整理";
  else if (state === "waiting" || state === "running") label = state === "waiting" ? labels.pending : labels.running;
  else if (state === "unknown") label = "整理结果待核实";
  else if (state === "failed" && job.state !== "retry" && job.state !== "dead-letter" && job.state !== "blocked")
    label = "整理失败";
  else if (job.state === "committed" && (state !== "completed" || !work)) label = "整理结果待核实";
  else if (job.state === "no-op" && reason?.startsWith("waiting-")) label = "等待整理";
  const counts = new Map<Change, number>();
  for (const entry of work?.changes ?? []) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  return {
    label: explanation && label !== labels.cancelled ? label + " · " + explanation : label,
    committedAt:
      work && ((job.state === "committed" && state === "completed") || (job.state === "no-op" && state === "no-change"))
        ? job.completedAt
        : null,
    lastSuccessfulAt: job.lastSuccessfulAt,
    counts: Array.from(counts, ([kind, count]) => changes[kind] + " " + count).join("、"),
    work: work && { attempt: work.attempt, calls: work.usage.calls, total: work.changes.length, retryAt: work.retryAt },
  };
}

export function KnowledgeReceipt({
  planId,
  occurrenceId,
  state,
  compact = false,
}: {
  planId: string;
  occurrenceId: string;
  state: Occurrence["state"];
  compact?: boolean;
}) {
  const allowed = useHasCapability("knowledge.jobs.read");
  const job = useCapability<Job>("knowledge.jobs.read", { jobId: occurrenceId, planId }, { enabled: allowed });
  const { zone } = useWorkbenchTimeZone();
  // Automation events refresh the occurrence query. The job has its own cache key.
  const previous = useRef({ occurrenceId, state });
  useEffect(() => {
    const changed = previous.current.occurrenceId === occurrenceId && previous.current.state !== state;
    previous.current = { occurrenceId, state };
    if (allowed && changed) void job.refetch();
  }, [allowed, state, occurrenceId, job.refetch]);
  if (!allowed) return <span>整理回执不可访问</span>;
  if (job.error && compact) return <span>整理回执读取失败</span>;
  if (job.error)
    return (
      <span>
        整理回执读取失败{" "}
        <Button variant="ghost" controlSize="compact" onClick={() => void job.refetch()}>
          重读整理回执
        </Button>
      </span>
    );
  if (job.isPending) return <span>正在读取整理回执…</span>;
  const result = job.data && consolidationResult(job.data, planId, occurrenceId, state);
  if (!result) return <span>无法核对本次整理回执</span>;
  if (compact) return <span>{result.label}</span>;
  const { work, committedAt } = result;
  return (
    <section
      className="automations-receipt"
      aria-label="知识整理回执"
      data-testid="knowledge-receipt"
      data-job-id={occurrenceId}
      data-job-plan={planId}
    >
      <strong role="status">
        <span key={result.label} className={controlMotion.fadeIn}>
          {result.label}
        </span>
      </strong>
      {work && (
        <>
          <p>
            尝试 {work.attempt} 次 · 模型调用 {work.calls} 次
          </p>
          <p>
            操作记录 {work.total} 条{result.counts && " · " + result.counts}
          </p>
          {work.retryAt && (job.data?.state === "retry" || job.data?.state === "blocked") && (
            <p>
              可重试时间 <time dateTime={work.retryAt}>{formatVaultInstant(work.retryAt, zone)}</time>
            </p>
          )}
        </>
      )}
      {committedAt && (
        <p>
          本次成功时间 <time dateTime={committedAt}>{formatVaultInstant(committedAt, zone)}</time>
        </p>
      )}
      {result.lastSuccessfulAt && result.lastSuccessfulAt !== committedAt && (
        <p>
          上次完整整理{" "}
          <time dateTime={result.lastSuccessfulAt}>{formatVaultInstant(result.lastSuccessfulAt, zone)}</time>
        </p>
      )}
      <Button variant="ghost" controlSize="compact" disabled={job.isFetching} onClick={() => void job.refetch()}>
        重读整理回执
      </Button>
    </section>
  );
}

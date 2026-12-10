import type { OccurrenceDetailSchema, TaskDispatchView } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { requestOpenMailDelivery, requestOpenTask, useCapability, useEngine, type ModuleProps } from "@huhu/workbench";
import type { z } from "zod";

export const occurrenceStateLabel = { waiting: "等待受理", running: "运行中", completed: "已完成", "no-change": "无变化", skipped: "已跳过", missed: "已错过", cancelled: "已取消", failed: "失败", unknown: "待核实" };
const effects = { accepted: "已受理", completed: "已完成", partial: "部分完成", failed: "失败", unknown: "待核实" };

export function OccurrenceDetail({ id, expectedPlanId, onOpenPlan, onNavigate }: { id: string; expectedPlanId?: string; onOpenPlan?(): void; onNavigate: ModuleProps["onNavigate"] }) {
  const engine = useEngine();
  const query = useCapability<z.infer<typeof OccurrenceDetailSchema> | null>("automations.plans.readOccurrence", { occurrenceId: id });
  const data = query.data;
  if (query.error)
    return (
      <p role="alert">
        {query.error.message} <Button onClick={() => void query.refetch()}>重新读取</Button>
      </p>
    );
  if (!data || (expectedPlanId && expectedPlanId !== data.occurrence.plan.planId)) return <p role="status">{query.isPending ? "正在读取发生记录…" : "原发生已移除或不可访问。"}</p>;
  const row = data.occurrence;
  return (
    <section data-testid="occurrence-detail">
      <h3>{occurrenceStateLabel[row.state]}</h3>
      <p>
        {row.timing.trigger === "manual" ? "立即运行" : "按排期触发"} · {row.actualAt ?? (row.timing.trigger === "scheduled" ? row.timing.scheduledFor : "等待执行")}
      </p>
      <details open={row.state !== "no-change"}>
        <summary>发生与领域回执</summary>
        <p>发生 {row.occurrenceId}</p>
        <p>
          计划 {row.plan.planId} · 修订 {row.plan.revision}
        </p>
        <p>
          {{ claimed: "已登记", dispatched: "已派发", acknowledged: "已收到回执" }[row.phase]}
          {row.reason && " · " + row.reason}
        </p>
        {data.effects.map((effect) => (
          <article key={effect.effectId} data-effect-id={effect.effectId}>
            <h4>{effects[effect.state]}</h4>
            <p>{effect.safeSummary}</p>
            <p>
              效果 {effect.effectId} · 操作 {effect.operationRef}
            </p>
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
            {effect.domainRef?.kind === "task-automation" && <TaskEffect operationRef={effect.domainRef.id} onNavigate={onNavigate} />}
          </article>
        ))}
        {!data.effects.length && <p>尚无领域回执。</p>}
      </details>
      {onOpenPlan && <Button onClick={onOpenPlan}>打开原计划</Button>}
    </section>
  );
}
function TaskEffect({ operationRef, onNavigate }: { operationRef: string; onNavigate: ModuleProps["onNavigate"] }) {
  const receipt = useCapability<{ createdTaskId: string | null; executions: { receipt: TaskDispatchView }[] } | null>("tasks.automation.receipt", { operationRef });
  if (receipt.error) return <p role="alert">{receipt.error.message}</p>;
  const ids = new Set([receipt.data?.createdTaskId, ...(receipt.data?.executions.map((r) => r.receipt.taskId) ?? [])]);
  return (
    <>
      {[...ids].map(
        (id) =>
          id &&
          onNavigate && (
            <Button
              key={id}
              onClick={() => {
                requestOpenTask(id);
                onNavigate("tasks");
              }}
            >
              查看任务 {id}
            </Button>
          ),
      )}
    </>
  );
}

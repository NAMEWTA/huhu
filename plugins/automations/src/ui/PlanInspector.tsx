import { DOMAIN_AUTOMATION_ACTIONS, type PlanMutationResultSchema } from "@huhu/contracts";
import { Badge, Button, Dialog, useRetainedValue, useWorkbenchFeedback } from "@huhu/ui";
import { createPlanIntentId, useEngine, useQueryClient, useWorkbenchTimeZone, type ModuleProps } from "@huhu/workbench";
import {
  AutomationPlanFields,
  usePlanSubmission,
  type AutomationPlanDetail,
} from "@huhu/workbench/automation-plan-fields";
import { useState, useEffect, useRef } from "react";
import { AlertCircle, ArrowUpRight, Clock3 } from "lucide-react";
import type { z } from "zod";
import { isConsolidation, KnowledgeReceipt } from "./KnowledgeReceipt.js";
import { blockedLabel, nextTriggerText } from "./plan-presentation.js";
import { occurrenceStateLabel } from "./OccurrenceDetail.js";
import { TerminalPlanApproval } from "./TerminalApproval.js";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  stateLabel,
  operationLabel,
  operationSuccess,
  type Operation,
  type OperationRequest,
} from "./plan-directory-model.js";

export function PlanInspector({
  returning,
  beforeLeave,
  openRecord,
  plan,
  active,
  paused,
  writable,
  reload,
  source,
  sourceName,
  targetName,
  history,
  registerLeaveGuard,
  feedback,
  request,
  handled,
}: {
  returning: { current: boolean };
  beforeLeave: (() => Promise<boolean>) | undefined;
  openRecord(id: string): void;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
  plan: AutomationPlanDetail;
  active: boolean;
  paused: boolean;
  writable: boolean;
  reload(): Promise<unknown>;
  source: (() => void) | undefined;
  sourceName: string;
  targetName: string;
  history(): void;
  feedback: ReturnType<typeof useWorkbenchFeedback>;
  request: OperationRequest | null;
  handled(): void;
}) {
  const write = usePlanSubmission("operate:" + plan.planId);
  const engine = useEngine();
  const cache = useQueryClient();
  const [confirm, setConfirm] = useState<OperationRequest | null>(null);
  const displayed = useRetainedValue(confirm);
  const [admitted, setAdmitted] = useState<string>();
  const latest = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!active) return;
    const target = returning.current && latest.current ? latest.current : heading.current;
    returning.current = false;
    target?.focus({ preventScroll: true });
  }, [plan.planId, active, returning]);
  useEffect(() => {
    if (!request) return;
    if (
      writable &&
      request.revision === plan.revision &&
      plan.policy.allowedOperations.includes(request.operation) &&
      !write.original
    )
      setConfirm(request);
    else feedback("计划已变化，请重新核对后操作", "error");
    handled();
  }, [request, plan.revision, plan.policy.allowedOperations, writable, write.original, feedback, handled]);

  async function confirmOperation(operation: Operation) {
    if (beforeLeave && !(await beforeLeave())) return;
    setConfirm({ id: plan.planId, revision: plan.revision, operation });
  }

  async function submit(input: OperationRequest) {
    const result = await write.submit("automations.plans." + input.operation, {
      planId: input.id,
      expectedRevision: input.revision,
    });
    if (!result) return;
    if (result.outcome === "not-accepted") {
      feedback("计划操作未完成", "error");
      return;
    }
    if (result.outcome === "admitted") {
      const { occurrence } = result;
      if (
        input.operation !== "runNow" ||
        occurrence.plan.planId !== input.id ||
        occurrence.plan.revision !== input.revision
      ) {
        feedback("受理记录与当前计划不符，请核对触发记录", "error");
        return;
      }
      setConfirm(null);
      setAdmitted(occurrence.occurrenceId);
      feedback(operationSuccess.runNow, "info");
      await reload();
      return;
    }
    if (
      result.plan.planId !== input.id ||
      input.operation === "runNow" ||
      (input.operation === "delete" && result.plan.state !== "retired") ||
      (input.operation === "pause" && result.plan.intent !== "paused") ||
      (input.operation === "resume" && result.plan.intent !== "enabled")
    ) {
      feedback("回执与请求不符，请重新读取计划", "error");
      return;
    }
    setConfirm(null);
    const message = operationSuccess[input.operation];
    if (result.outcome === "completed" && (input.operation === "pause" || input.operation === "resume")) {
      const next = input.operation === "pause" ? "resume" : "pause";
      const receipt = result.plan;
      const intentId = createPlanIntentId();
      let used = false;
      feedback(message, "success", {
        duration: 5000,
        action: { label: "撤销", onClick: () => void undo() },
      });
      async function undo() {
        if (used) return;
        used = true;
        try {
          const inverse = await engine.call<z.infer<typeof PlanMutationResultSchema>>(
            "automations.plans." + next,
            {
              planId: receipt.planId,
              expectedRevision: receipt.revision,
              intentId,
            },
            { write: true, idempotencyKey: intentId },
          );
          if (
            inverse.outcome === "completed" &&
            inverse.plan.planId === receipt.planId &&
            inverse.plan.intent === (next === "pause" ? "paused" : "enabled")
          )
            feedback("已撤销，" + operationSuccess[next]);
          else feedback("撤销未完成，请重新查看计划", "error");
        } catch {
          feedback("无法确认撤销结果，请重新查看计划", "error");
        } finally {
          await cache.invalidateQueries({
            predicate: ({ queryKey }) =>
              queryKey[0] === engine.vaultId && String(queryKey[1]).startsWith("automations.plans."),
          });
        }
      }
    } else {
      feedback(message);
    }
    await reload();
  }

  const operation = displayed?.operation;
  const changed =
    !!confirm &&
    !write.original &&
    (confirm.revision !== plan.revision || !plan.policy.allowedOperations.includes(confirm.operation));
  const consolidation = isConsolidation(plan);
  const { zone } = useWorkbenchTimeZone();
  const unavailable =
    plan.state === "retired" ||
    (plan.availability.state === "blocked" &&
      ["target-unavailable", "plugin-disabled"].includes(plan.availability.reason));
  const nextTime = nextTriggerText(plan, zone);
  const reason =
    plan.availability.state === "blocked"
      ? plan.availability.reason === "needs-adjustment"
        ? "请调整计划"
        : blockedLabel[plan.availability.reason]
      : null;
  const schedule = plan.nextAt && plan.scheduleSummary === `一次性 · ${nextTime}` ? "一次性" : plan.scheduleSummary;
  const operations = plan.policy.allowedOperations
    .filter((op) => op !== "update")
    .sort((a, b) => Number(a === "delete") - Number(b === "delete"));
  return (
    <>
      <header className="automations-inspector-heading">
        <h2 ref={heading} tabIndex={-1} data-detail-focus>
          {plan.title}
        </h2>
        <Badge
          tone={plan.state === "scheduled" && !paused ? "success" : plan.state === "blocked" ? "warning" : "neutral"}
        >
          {stateLabel[plan.state]}
        </Badge>
      </header>
      {reason && (
        <p className="automations-plan-blocked" role="status">
          <AlertCircle size={16} aria-hidden />
          {plan.target.kind === "knowledge-stage" &&
          plan.availability.state === "blocked" &&
          plan.availability.reason === "credentials-unavailable"
            ? "请检查知识模型设置和凭据"
            : reason}
        </p>
      )}
      {paused && <p role="status">全局暂停中，单条计划的启用设置保留。</p>}
      {!writable && <p>当前资料库只读或计划暂不可写。</p>}
      <dl className="automations-facts">
        {targetName && targetName !== plan.title && (
          <>
            <dt>执行目标</dt>
            <dd>{targetName}</dd>
          </>
        )}
        <dt>排期</dt>
        <dd className="automations-interval">
          <Clock3 size={14} aria-hidden />
          {schedule}
        </dd>
        <dt>{paused && plan.nextAt ? "原排期" : consolidation ? "下次检查" : "下次触发"}</dt>
        <dd>
          {plan.nextAt && plan.state === "scheduled" ? (
            <time dateTime={plan.nextAt}>{nextTime}</time>
          ) : reason ? (
            "暂不触发"
          ) : (
            nextTime
          )}
        </dd>
        <dt>来源</dt>
        <dd>
          {source && !unavailable ? (
            <Button
              variant="ghost"
              controlSize="compact"
              icon={ArrowUpRight}
              aria-label={`打开来源${sourceName}`}
              onClick={async () => {
                if (!beforeLeave || (await beforeLeave())) source();
              }}
            >
              {sourceName}
            </Button>
          ) : (
            sourceName
          )}
        </dd>
        <dt>管理方式</dt>
        <dd>{plan.managementKind === "builtin" ? "内置计划，由来源模块管理，不能删除" : "用户计划"}</dd>
      </dl>
      {consolidation && (
        <p className="automations-plan-rule">
          {plan.state === "paused" && "整理计划已暂停。"}自动检查需同时满足 24 小时和 5
          条独立会话。手动整理可跳过这两个门槛。
        </p>
      )}
      <section className="automations-latest" aria-label="触发记录">
        {admitted && admitted !== plan.lastOccurrence?.occurrenceId && (
          <Button onClick={() => openRecord(admitted)}>已受理手动请求，查看本次记录</Button>
        )}
        {plan.lastOccurrence ? (
          <>
            <Button
              ref={latest}
              variant="ghost"
              layout="item"
              onClick={() => openRecord(plan.lastOccurrence!.occurrenceId)}
            >
              最近触发 · {occurrenceStateLabel[plan.lastOccurrence.state]} ·{" "}
              <time dateTime={plan.lastOccurrence.at}>{formatVaultInstant(plan.lastOccurrence.at, zone)}</time>
            </Button>
            {active && consolidation && (
              <KnowledgeReceipt
                planId={plan.planId}
                occurrenceId={plan.lastOccurrence.occurrenceId}
                state={plan.lastOccurrence.state}
              />
            )}
          </>
        ) : (
          !admitted && <span>尚未触发</span>
        )}
        <Button variant="ghost" controlSize="compact" onClick={history}>
          查看触发记录
        </Button>
      </section>
      <section className="automations-schedule">
        <AutomationPlanFields
          sourceName={sourceName}
          targetName={targetName}
          registerLeaveGuard={registerLeaveGuard}
          plan={plan}
          writable={writable && !unavailable && !write.busy && !write.original}
          reload={reload}
          onSaved={() => feedback("计划已更新")}
        />
      </section>
      {plan.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal &&
        writable &&
        !unavailable &&
        engine.endpoint.host.kind === "desktop" && (
          <TerminalPlanApproval planId={plan.planId} revision={plan.revision} />
        )}
      {writable && operations.length > 0 && (
        <div className="automations-plan-actions" data-control-toolbar>
          {operations.map((op) => (
            <Button
              key={op}
              variant={op === "delete" ? "danger" : "secondary"}
              disabled={write.busy || !!write.original}
              onClick={() => void confirmOperation(op)}
            >
              {operationLabel[op]}
            </Button>
          ))}
        </div>
      )}
      {write.original && !confirm && (
        <Button
          onClick={() => {
            const op = write.original?.capability.split(".").at(-1);
            const original = write.original?.input;
            if (
              op &&
              Object.hasOwn(operationLabel, op) &&
              original?.["planId"] === plan.planId &&
              typeof original["expectedRevision"] === "string"
            ) {
              setConfirm({ id: plan.planId, revision: original["expectedRevision"], operation: op as Operation });
            }
          }}
        >
          核对原请求
        </Button>
      )}
      {write.message && !confirm && <p role="alert">{write.message}</p>}
      {displayed && operation && (
        <Dialog
          open={confirm !== null}
          title={operationLabel[operation]}
          initialFocusRef={cancel}
          onClose={() => {
            if (!write.busy) setConfirm(null);
          }}
          busy={write.busy}
          actions={
            <>
              <Button ref={cancel} disabled={write.busy} onClick={() => setConfirm(null)}>
                取消
              </Button>
              <Button
                variant={operation === "delete" ? "danger" : "primary"}
                loading={write.busy}
                disabled={!writable || changed}
                onClick={() => {
                  if (confirm && writable && !changed) void submit(confirm);
                }}
              >
                {write.original ? "核对原请求" : "确认" + operationLabel[operation]}
              </Button>
            </>
          }
        >
          <p>
            {operationLabel[operation]}「{plan.title}」
          </p>
          <p>
            {plan.scheduleSummary}
            {targetName && targetName !== plan.title && ` · ${targetName}`}
          </p>
          {operation === "resume" && paused && <p>全局暂停仍生效。恢复全局自动运行后才会按排期触发。</p>}
          {operation === "runNow" && (
            <p>立即运行将产生真实效果。{consolidation && "本次手动整理不改变启用设置或下次检查时间。"}</p>
          )}
          {operation === "delete" && <p>只删除此计划，保留来源和已有触发记录。</p>}
          {changed && <p role="alert">计划或可用操作已变化，请关闭后重新确认。</p>}
          {write.message && <p role="alert">{write.message}</p>}
        </Dialog>
      )}
    </>
  );
}

import type { PlanDraft, PlanFieldError, PlanPreviewSchema } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button } from "@huhu/ui";
import { useEffect, useState } from "react";
import type { z } from "zod";
import { useCapability } from "./engine-client/react.js";
import { usePlanSubmission } from "./AutomationPlanFields.js";
import { useWorkbenchTimeZone } from "./settings/WorkbenchTimeZone.js";

export function PlanPreviewSave({
  draft,
  scope,
  writable,
  saved,
  onBusy,
  onPending,
  reasonLabel,
  onInvalidDraft,
  onFieldErrors,
}: {
  draft: PlanDraft | null;
  scope: string;
  reasonLabel?(reason: string): string;
  onInvalidDraft?(): void;
  onFieldErrors?(errors: readonly PlanFieldError[]): void;
  writable: boolean;
  saved(id: string): void;
  onPending?(value: boolean): void;
  onBusy?(value: boolean): void;
}) {
  const [requested, setRequested] = useState<PlanDraft | null>(null);
  const current = draft !== null && JSON.stringify(requested) === JSON.stringify(draft);
  const preview = useCapability<z.infer<typeof PlanPreviewSchema>>("automations.plans.preview", requested, {
    enabled: current,
  });
  const { zone } = useWorkbenchTimeZone();
  const zoneMatches = zone !== null && zone === preview.data?.timeZone;
  const write = usePlanSubmission("create:" + scope);
  useEffect(() => {
    onPending?.(!!write.original);
  }, [onPending, write.original]);
  return (
    <section>
      <Button
        disabled={(!draft && !onInvalidDraft) || write.busy || !!write.original}
        onClick={() => {
          if (!draft) {
            onInvalidDraft?.();
            return;
          }
          if (current) void preview.refetch();
          else setRequested(draft);
        }}
      >
        预览计划
      </Button>
      {current && preview.isFetching && <p role="status">正在核对计划…</p>}
      {current && preview.error && <p role="alert">{preview.error.message}</p>}
      {current && preview.data && (
        <>
          <p>{preview.data.safeSummary}</p>
          {preview.data.details &&
            (preview.data.details.candidateCount > 0 || preview.data.details.skippedCount > 0) && (
              <section aria-label="候选与跳过">
                <h4>候选任务（{preview.data.details.candidateCount}）</h4>
                <ul>
                  {preview.data.details.candidates.map((item, index) => (
                    <li key={index}>{item.title}</li>
                  ))}
                </ul>
                {preview.data.details.candidateCount > preview.data.details.candidates.length && (
                  <p>
                    另有 {preview.data.details.candidateCount - preview.data.details.candidates.length} 项候选未列出。
                  </p>
                )}
                <h4>跳过任务（{preview.data.details.skippedCount}）</h4>
                <ul>
                  {preview.data.details.skipped.map((item, index) => (
                    <li key={index}>
                      {item.title} · {reasonLabel?.(item.reason) ?? item.reason}
                      {item.detail && " · " + item.detail}
                    </li>
                  ))}
                </ul>
                {preview.data.details.skippedCount > preview.data.details.skipped.length && (
                  <p>另有 {preview.data.details.skippedCount - preview.data.details.skipped.length} 项跳过未列出。</p>
                )}
              </section>
            )}
          {zoneMatches ? (
            <ol>
              {preview.data.next.map((time) => (
                <li key={time}>
                  <time dateTime={time}>{formatVaultInstant(time, zone, { includeYear: true })}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p role="status">{zone ? "时区已更改，请重新预览计划。" : "时间暂不可用，请检查全局时区设置。"}</p>
          )}
        </>
      )}
      <Button
        disabled={
          !writable ||
          write.busy ||
          (!write.original && (!current || !preview.isSuccess || preview.isFetching || !zoneMatches))
        }
        onClick={async () => {
          onBusy?.(true);
          const result = await write.submit("automations.plans.createUser", { ...draft });
          onBusy?.(false);
          if (result?.outcome === "not-accepted" && result.error.kind === "field-validation")
            onFieldErrors?.(result.error.fields);
          if (result?.outcome === "completed") {
            setRequested(null);
            saved(result.plan.planId);
          }
        }}
      >
        {write.original ? "核对原请求" : "保存计划"}
      </Button>
      {write.message && <p role="alert">{write.message}</p>}
    </section>
  );
}

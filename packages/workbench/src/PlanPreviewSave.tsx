import type { PlanDraft, PlanPreviewSchema } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { useEffect, useState } from "react";
import type { z } from "zod";
import { useCapability } from "./engine-client/react.js";
import { usePlanSubmission } from "./AutomationPlanFields.js";

export function PlanPreviewSave({ draft, scope, writable, saved, onBusy, onPending }: { draft: PlanDraft | null; scope: string; writable: boolean; saved(id: string): void; onPending?(value: boolean): void; onBusy?(value: boolean): void }) {
  const [requested, setRequested] = useState<PlanDraft | null>(null);
  const current = draft !== null && JSON.stringify(requested) === JSON.stringify(draft);
  const preview = useCapability<z.infer<typeof PlanPreviewSchema>>("automations.plans.preview", requested, { enabled: current });
  const write = usePlanSubmission("create:" + scope);
  useEffect(() => {
    onPending?.(!!write.original);
  }, [onPending, write.original]);
  return (
    <section>
      <Button
        disabled={!draft || write.busy || !!write.original}
        onClick={() => {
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
          <p>
            {preview.data.safeSummary} · {preview.data.timeZone}
          </p>
          <ol>
            {preview.data.next.map((time) => (
              <li key={time}>
                <time dateTime={time}>{new Date(time).toLocaleString(undefined, { timeZone: preview.data!.timeZone })}</time>
              </li>
            ))}
          </ol>
        </>
      )}
      <Button
        disabled={!writable || write.busy || (!write.original && (!current || !preview.isSuccess || preview.isFetching))}
        onClick={async () => {
          onBusy?.(true);
          const result = await write.submit("automations.plans.createUser", { ...draft });
          onBusy?.(false);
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

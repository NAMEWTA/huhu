import { type PlanListPageSchema } from "@huhu/contracts";
import { ActionMenu, IconButton, type useWorkbenchFeedback } from "@huhu/ui";
import { useState } from "react";
import { MoreHorizontal, Pause } from "lucide-react";
import type { z } from "zod";
import { operationLabel, type OperationRequest } from "./plan-directory-model.js";
import { usePlanSubmission } from "@huhu/workbench/automation-plan-fields";
import { usePlanUndo } from "./plan-undo.js";

type Page = z.infer<typeof PlanListPageSchema>;
type Row = Page["plans"][number];
export function PlanRowActions({
  row,
  writable,
  feedback,
  beforeLeave,
  permission,
  openPlan,
  openHistory,
  operate,
}: {
  row: Row;
  writable: boolean;
  feedback: ReturnType<typeof useWorkbenchFeedback>;
  beforeLeave: (() => Promise<boolean>) | undefined;
  permission: Page["permissions"][number] | undefined;
  openPlan(): void;
  openHistory(): void;
  operate(request: OperationRequest, anchor?: HTMLButtonElement): void;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const label = `更多操作 ${row.title}`;
  const operations =
    writable && permission?.planId === row.planId && permission.revision === row.revision
      ? permission.allowedOperations.filter((op) => op !== "update")
      : [];

  const write = usePlanSubmission("operate:" + row.planId);
  const offerUndo = usePlanUndo(feedback);
  async function pause() {
    if (!operations.includes("pause") || write.busy || write.original || (beforeLeave && !(await beforeLeave())))
      return;
    const result = await write.submit("automations.plans.pause", {
      planId: row.planId,
      expectedRevision: row.revision,
    });
    if (!result) {
      feedback("请打开计划核对暂停结果", "error");
      return;
    }
    if (
      result.outcome !== "completed" ||
      result.plan.planId !== row.planId ||
      result.plan.intent !== "paused" ||
      result.plan.revision === row.revision
    ) {
      feedback("暂停未确认，请重新读取计划", "error");
      return;
    }
    offerUndo("pause", result.plan);
  }
  return (
    <>
      {operations.includes("pause") && row.state === "scheduled" && !write.original && (
        <IconButton icon={Pause} label={"暂停计划 " + row.title} disabled={write.busy} onClick={() => void pause()} />
      )}
      <IconButton
        ref={setAnchor}
        disabled={write.busy}
        icon={MoreHorizontal}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      />
      <ActionMenu
        open={open}
        anchor={anchor}
        align="end"
        label={label}
        onOpenChange={setOpen}
        items={[
          { id: "open", label: "打开计划", run: openPlan },
          { id: "history", label: "查看触发记录", run: openHistory },
          ...operations.map((operation) => ({
            id: operation,
            label: operationLabel[operation],
            run: () => operate({ id: row.planId, revision: row.revision, operation }, anchor ?? undefined),
          })),
        ]}
      />
    </>
  );
}

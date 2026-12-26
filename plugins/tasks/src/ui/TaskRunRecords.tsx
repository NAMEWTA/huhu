import type { TaskDto } from "@huhu/contracts";
import { useCapability, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import type { TaskDispatchView, TaskRunSummary } from "../engine/dispatch-store.js";
import type { DispatchSummaryView } from "./task-summary-query.js";
import { TaskDispatchPanel } from "./TaskDispatchPanel.js";

export function TaskRunRecords({
  dispatchSummary,
  task,
  zone,
  onOpenAgent,
  onNavigate,
  destination,
}: {
  task: TaskDto;
  dispatchSummary: DispatchSummaryView;
  zone: string | undefined;
  onOpenAgent(): void;
  onNavigate?: ModuleProps["onNavigate"];
  destination?: TaskDestination | undefined;
}) {
  const runs = useCapability<TaskRunSummary[]>("tasks.runs", { id: task.id });
  const managed = useCapability<TaskDispatchView[]>("tasks.dispatch.list", { taskId: task.id });
  return (
    <TaskDispatchPanel
      dispatchSummary={dispatchSummary}
      task={task}
      zone={zone}
      destination={destination}
      runs={runs.data ?? []}
      rows={managed.data}
      readError={managed.error ?? runs.error}
      onOpenAgent={onOpenAgent}
      onNavigate={onNavigate}
    />
  );
}

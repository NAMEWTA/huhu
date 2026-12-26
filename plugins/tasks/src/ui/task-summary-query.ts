import { type TaskDispatchKey, type TaskDispatchSummary, type TaskDto } from "@huhu/contracts";
import { useCapability } from "@huhu/workbench";
import { useMemo } from "react";

type Identity = Pick<TaskDto, "id" | "inputRevision" | "inputHash">;
export const summaryKey = (task: Identity) => `${task.id}:${task.inputRevision}:${task.inputHash}`;
const inputOf = ({ id, inputRevision, inputHash }: Identity): TaskDispatchKey => ({
  taskId: id,
  inputRevision,
  inputHash,
});
export interface DispatchSummaryView {
  value: TaskDispatchSummary | undefined;
  loading: boolean;
  error: Error | null;
}

/** One capability read for the board, editor lock and selected run panel. A
 * separately resolved navigation target may precede the normal list; a draft
 * retained only for display is never itself an authority to fetch that target.
 */
export function useTaskSummaryBatch(tasks: readonly TaskDto[], separatelyRead: TaskDto | undefined) {
  const inputs = useMemo(() => {
    const rows = tasks.filter((task) => task.type === "agent").map(inputOf);
    if (
      separatelyRead?.type === "agent" &&
      !rows.some(
        (row) =>
          row.taskId === separatelyRead.id &&
          row.inputRevision === separatelyRead.inputRevision &&
          row.inputHash === separatelyRead.inputHash,
      )
    )
      rows.push(inputOf(separatelyRead));
    return rows;
  }, [tasks, separatelyRead]);
  const result = useCapability<TaskDispatchSummary[]>(
    "tasks.dispatch.summaries",
    { inputs },
    { enabled: inputs.length > 0 },
  );
  const summaries = useMemo(
    () =>
      new Map(
        (result.data ?? []).map((s) => [
          summaryKey({ id: s.taskId, inputRevision: s.inputRevision, inputHash: s.inputHash }),
          s,
        ]),
      ),
    [result.data],
  );
  return { summaries, loading: result.isLoading, error: result.error };
}

/** Narrow disconnect repair to the displayed task and the current input identity.
 * Ordinary connected changes remain owned by the shared EngineSession event path.
 */
export function matchesTaskRecovery(key: readonly unknown[], vaultId: string, task: Identity): boolean {
  const [vault, name, input] = key;
  if (vault !== vaultId || typeof input !== "object" || input === null) return false;
  if (name === "tasks.runs") return "id" in input && input.id === task.id;
  if (name === "tasks.dispatch.list" || name === "tasks.questions.list")
    return "taskId" in input && input.taskId === task.id;
  if (name !== "tasks.dispatch.summaries" || !("inputs" in input) || !Array.isArray(input.inputs)) return false;
  return input.inputs.some(
    (row: unknown) =>
      typeof row === "object" &&
      row !== null &&
      "taskId" in row &&
      row.taskId === task.id &&
      "inputRevision" in row &&
      row.inputRevision === task.inputRevision &&
      "inputHash" in row &&
      row.inputHash === task.inputHash,
  );
}

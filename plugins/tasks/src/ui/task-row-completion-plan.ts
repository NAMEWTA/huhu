import type { TaskDto } from "@huhu/contracts";

type StatusWitness = Pick<TaskDto, "id" | "status">;
type ExitEntry = { view: string; settled: boolean };

export function classifyTaskCompletions<T extends ExitEntry>(
  completions: ReadonlyMap<string, T>,
  rowView: string,
  tasks: readonly StatusWitness[],
) {
  const obsolete = [...completions].filter(
    ([id, completion]) =>
      completion.view !== rowView || (completion.settled && tasks.find((task) => task.id === id)?.status !== "open"),
  );
  const active = [...completions].filter(
    ([id, completion]) =>
      !completion.settled &&
      completion.view === rowView &&
      tasks.some((task) => task.id === id && task.status === "completed"),
  );
  return { obsolete, active };
}

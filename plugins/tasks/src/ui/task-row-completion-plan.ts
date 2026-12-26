import type { TaskDto } from "@huhu/contracts";

type StatusWitness = Pick<TaskDto, "id" | "status">;
type ExitEntry = { view: string; settled: boolean };

export function classifyTaskCompletions<T extends ExitEntry>(
  completions: ReadonlyMap<string, T>,
  rowView: string,
  tasks: readonly StatusWitness[],
) {
  const obsolete: [string, T][] = [];
  const active: [string, T][] = [];
  // One ordinary row needs no extra index. For settled rows the original find
  // picks the first matching status; an unsettled row accepts any completed duplicate.
  if (completions.size <= 1) {
    for (const item of completions) {
      const [id, entry] = item;
      if (entry.view !== rowView || (entry.settled && tasks.find((task) => task.id === id)?.status !== "open"))
        obsolete.push(item);
      else if (!entry.settled && tasks.some((task) => task.id === id && task.status === "completed"))
        active.push(item);
    }
    return { obsolete, active };
  }

  const needed = new Map<string, boolean>();
  for (const [id, entry] of completions) if (entry.view === rowView) needed.set(id, entry.settled);
  const matched = new Set<string>();
  for (const task of tasks) {
    if (!needed.size) break;
    const id = task.id;
    const settled = needed.get(id);
    if (settled === undefined) continue;
    if (settled) {
      if (task.status === "open") matched.add(id);
      needed.delete(id);
    } else if (task.status === "completed") {
      matched.add(id);
      needed.delete(id);
    }
  }

  // Preserve transition insertion order and exact entry identities for the
  // later state updater, including a stale timer racing a replacement entry.
  for (const item of completions) {
    const [id, entry] = item;
    if (entry.view !== rowView || (entry.settled && !matched.has(id))) obsolete.push(item);
    else if (!entry.settled && matched.has(id)) active.push(item);
  }
  return { obsolete, active };
}

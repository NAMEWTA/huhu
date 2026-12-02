import type { TaskDto } from "@huhu/contracts";
import { Banner, Button, Field, Select } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useId, useState } from "react";

export function TaskDependencyPanel({ task, tasks, writable, onOpen, onChanged }: { task: TaskDto; tasks: readonly TaskDto[]; writable: boolean; onOpen(id: string): void; onChanged(): void }) {
  const engine = useEngine();
  const [beforeId, setBefore] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputId = useId();
  const byId = new Map(tasks.map((row) => [row.id, row]));
  const blocked = new Set([task.id, ...task.prerequisiteIds]);
  const options = tasks.filter((row) => !row.readOnly && !blocked.has(row.id));

  async function edit(action: "add" | "remove", beforeId: string, afterId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await engine.call(`tasks.dependencies.${action}`, { beforeId, afterId, expectedGraphVersion: task.graphVersion }, { write: true });
      if (action === "add") setBefore("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      onChanged();
      setBusy(false);
    }
  }

  const relations = (ids: string[], before: boolean) =>
    ids.map((id) => {
      const related = byId.get(id);
      const title = related?.title ?? id;
      return (
        <li key={id}>
          <Button variant="ghost" disabled={!related} onClick={() => onOpen(id)}>
            {title}
          </Button>
          {writable && (before || (related && !related.readOnly)) ? (
            <Button variant="ghost" aria-label={`移除与 ${title} 的依赖`} disabled={busy} onClick={() => void edit("remove", before ? id : task.id, before ? task.id : id)}>
              移除
            </Button>
          ) : null}
        </li>
      );
    });

  return (
    <section className="hu-tw-detail-section" data-testid="task-dependencies">
      <h3>前置任务</h3>
      {task.prerequisiteIds.length ? <ul>{relations(task.prerequisiteIds, true)}</ul> : null}
      {writable && options.length ? (
        <div className="row">
          <Field label="选择前置任务" htmlFor={inputId}>
            <Select id={inputId} value={beforeId} onChange={(event) => setBefore(event.currentTarget.value)}>
              <option value="">选择任务</option>
              {options.map((row) => (
                <option key={row.id} value={row.id}>
                  {[...row.folderPath, row.title].join(" / ")}
                </option>
              ))}
            </Select>
          </Field>
          <Button disabled={busy || !beforeId} onClick={() => void edit("add", beforeId, task.id)}>
            添加前置
          </Button>
        </div>
      ) : null}
      {task.dependentIds.length ? (
        <>
          <h3>后续任务</h3>
          <ul>{relations(task.dependentIds, false)}</ul>
        </>
      ) : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
    </section>
  );
}

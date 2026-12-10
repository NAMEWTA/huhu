import type { TaskDto } from "@huhu/contracts";
import { Button, Dialog, Field, IconButton, Select } from "@huhu/ui";
import { CornerDownRight, Plus, X } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { useDependencyEdit } from "./dependency-edit.js";
import { t } from "./i18n.js";

type Direction = "before" | "after";
type RelationDialog = ({ kind: "add"; direction: Direction; otherId: string } | { kind: "remove"; direction: Direction; beforeId: string; afterId: string; beforeTitle: string; afterTitle: string; graphVersion: string }) & { open: boolean };

const directions = ["before", "after"] as const;

export function TaskDependencyPanel({ task, tasks, writable, onOpen, onChanged }: { task: TaskDto; tasks: readonly TaskDto[]; writable: boolean; onOpen(id: string): void; onChanged(): void }) {
  const [dialog, setDialog] = useState<RelationDialog | null>(null);
  const edits = useDependencyEdit(onChanged);
  const inputId = useId();
  const picker = useRef<HTMLSelectElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const addBefore = useRef<HTMLButtonElement>(null);
  const addAfter = useRef<HTMLButtonElement>(null);
  const returnAfterRemove = useRef<HTMLButtonElement>(null);
  const relatedIds = { before: task.prerequisiteIds, after: task.dependentIds };
  const hasRelations = task.prerequisiteIds.length + task.dependentIds.length > 0;
  const byId = useMemo(() => (hasRelations ? new Map(tasks.map((row) => [row.id, row])) : null), [hasRelations, tasks]);
  const canEdit = writable && !task.readOnly;

  function optionsFor(direction: Direction) {
    const excluded = new Set([task.id, ...relatedIds[direction]]);
    return tasks.filter((row) => !row.readOnly && !row.recoveryProblem && !excluded.has(row.id));
  }

  function openAdd(direction: Direction) {
    edits.clear();
    setDialog({ kind: "add", direction, otherId: optionsFor(direction)[0]?.id ?? "", open: true });
  }

  function openRemove(direction: Direction, id: string, title: string) {
    const before = direction === "before";
    edits.clear();
    returnAfterRemove.current = null;
    setDialog({
      kind: "remove",
      direction,
      beforeId: before ? id : task.id,
      afterId: before ? task.id : id,
      beforeTitle: before ? title : task.title,
      afterTitle: before ? task.title : title,
      graphVersion: task.graphVersion,
      open: true,
    });
  }

  function close() {
    if (edits.isBusy()) return;
    setDialog((current) => current && { ...current, open: false });
  }

  const add = dialog?.kind === "add" ? dialog : null;
  const remove = dialog?.kind === "remove" ? dialog : null;
  const options = add ? optionsFor(add.direction) : [];
  const chosen = add && options.some((row) => row.id === add.otherId);
  const stale = Boolean(remove && remove.graphVersion !== task.graphVersion);
  const canWrite = canEdit && !edits.busy;

  async function submitAdd() {
    if (!add?.open || !canWrite || !chosen) return;
    const [beforeId, afterId] = add.direction === "before" ? [add.otherId, task.id] : [task.id, add.otherId];
    if (await edits.run("add", beforeId, afterId, task.graphVersion)) close();
  }

  async function submitRemove() {
    if (!remove?.open || !canWrite || stale) return;
    if (await edits.run("remove", remove.beforeId, remove.afterId, remove.graphVersion)) {
      returnAfterRemove.current = (remove.direction === "before" ? addBefore : addAfter).current;
      close();
    }
  }

  return (
    <div data-testid="task-dependencies">
      {directions.map((direction) => (
        <section key={direction} className="tasks-detail-section">
          <div className="tasks-detail-section-head">
            <h3>{t.graph[direction]}</h3>
          </div>
          <div className="tasks-detail-card tasks-detail-relations">
            {relatedIds[direction].length ? (
              <ul>
                {relatedIds[direction].map((id) => {
                  const related = byId?.get(id);
                  const title = related?.title ?? id;
                  const removable = canEdit && (direction === "before" || (related && !related.readOnly && !related.recoveryProblem));
                  return (
                    <li key={id}>
                      <Button variant="ghost" icon={CornerDownRight} disabled={!related} onClick={() => onOpen(id)}>
                        {title}
                      </Button>
                      {removable ? <IconButton icon={X} label={`移除关联 ${title}`} disabled={!canWrite} onClick={() => openRemove(direction, id, title)} /> : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <Button ref={direction === "before" ? addBefore : addAfter} variant="ghost" icon={Plus} disabled={!canWrite} onClick={() => openAdd(direction)}>
              添加{t.graph[direction]}
            </Button>
          </div>
        </section>
      ))}
      {add ? (
        <Dialog
          open={add.open}
          onClose={close}
          onClosed={() => setDialog(null)}
          title={`添加${t.graph[add.direction]}`}
          description={add.direction === "before" ? `所选任务完成后，「${task.title}」才可做。` : `「${task.title}」完成后，所选任务才可做。`}
          testId="detail-dependency-add"
          initialFocusRef={options.length ? picker : cancel}
          busy={edits.busy}
          error={edits.error}
          compact
          actions={
            <>
              <Button ref={cancel} disabled={edits.busy} onClick={close}>
                {t.graph.keep}
              </Button>
              <Button variant="primary" disabled={!canWrite || !chosen} onClick={() => void submitAdd()}>
                添加
              </Button>
            </>
          }
        >
          <Field label="选择任务" htmlFor={inputId}>
            <Select ref={picker} id={inputId} value={chosen ? add.otherId : ""} disabled={!options.length || edits.busy} onChange={(event) => setDialog({ ...add, otherId: event.currentTarget.value })}>
              <option value="" disabled>
                {options.length ? "选择任务" : "没有可关联的任务"}
              </option>
              {options.map((row) => (
                <option key={row.id} value={row.id}>
                  {[...row.folderPath, row.title].join(" / ")}
                </option>
              ))}
            </Select>
          </Field>
        </Dialog>
      ) : null}
      {remove ? (
        <Dialog
          open={remove.open}
          onClose={close}
          onClosed={() => setDialog(null)}
          title={t.graph.unlinkTitle}
          description={t.graph.unlinkBody(remove.beforeTitle, remove.afterTitle)}
          testId="detail-dependency-remove"
          initialFocusRef={cancel}
          returnFocusRef={returnAfterRemove}
          busy={edits.busy}
          error={edits.error || (stale ? t.graph.confirmAgain : undefined)}
          compact
          actions={
            <>
              <Button ref={cancel} disabled={edits.busy} onClick={close}>
                {t.graph.keep}
              </Button>
              <Button variant="danger" disabled={!canWrite || stale} onClick={() => void submitRemove()}>
                {t.graph.unlink}
              </Button>
            </>
          }
        >
          <dl className="tasks-detail-facts">
            <div>
              <dt>{t.graph.before}</dt>
              <dd>{remove.beforeTitle}</dd>
            </div>
            <div>
              <dt>{t.graph.after}</dt>
              <dd>{remove.afterTitle}</dd>
            </div>
          </dl>
        </Dialog>
      ) : null}
    </div>
  );
}

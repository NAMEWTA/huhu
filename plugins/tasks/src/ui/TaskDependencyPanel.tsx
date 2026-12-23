import { ContentButton } from "@huhu/ui/controls";
import type { TaskDto } from "@huhu/contracts";
import { Button, Combobox, Dialog, IconButton } from "@huhu/ui";
import { CornerDownRight, Plus, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useDependencyEdit } from "./dependency-edit.js";
import { t } from "./i18n.js";

type Direction = "before" | "after";
type RelationDialog = (
  | { kind: "add"; direction: Direction; otherId: string }
  | {
      kind: "remove";
      direction: Direction;
      beforeId: string;
      afterId: string;
      beforeTitle: string;
      afterTitle: string;
      graphVersion: string;
    }
) & { open: boolean };

const directions = ["before", "after"] as const;

export function dependencyChoices(tasks: readonly TaskDto[], excluded: ReadonlySet<string>) {
  return tasks
    .filter((row) => !row.readOnly && !row.recoveryProblem && !excluded.has(row.id))
    .map((row) => ({
      value: row.id,
      label: [...(row.folderPath.length ? row.folderPath : [t.folderRoot]), row.title].join(" / "),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "zh"));
}

export function TaskDependencyPanel({
  task,
  tasks,
  writable,
  onOpen,
  onChanged,
}: {
  task: TaskDto;
  tasks: readonly TaskDto[];
  writable: boolean;
  onOpen(id: string): void;
  onChanged(): void;
}) {
  const [dialog, setDialog] = useState<RelationDialog | null>(null);
  const edits = useDependencyEdit(onChanged);
  const cancel = useRef<HTMLButtonElement>(null);
  const addBefore = useRef<HTMLButtonElement>(null);
  const addAfter = useRef<HTMLButtonElement>(null);
  const returnAfterRemove = useRef<Direction | null>(null);
  const relatedIds = { before: task.prerequisiteIds, after: task.dependentIds };
  const hasRelations = task.prerequisiteIds.length + task.dependentIds.length > 0;
  const byId = useMemo(() => (hasRelations ? new Map(tasks.map((row) => [row.id, row])) : null), [hasRelations, tasks]);
  const canEdit = writable && !task.readOnly;

  function openAdd(direction: Direction) {
    edits.clear();
    setDialog({ kind: "add", direction, otherId: "", open: true });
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
  const choices = useMemo(() => {
    if (!add) return [];
    const excluded = new Set([task.id, ...relatedIds[add.direction]]);
    const seen = new Set<string>();
    const pending = [task.id];
    // 前置不能是本任务的后代，后续不能是本任务的祖先。
    const index = new Map(tasks.map((row) => [row.id, row]));
    while (pending.length) {
      const id = pending.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      excluded.add(id);
      const current = index.get(id);
      if (current) pending.push(...(add.direction === "before" ? current.dependentIds : current.prerequisiteIds));
    }
    return dependencyChoices(tasks, excluded);
  }, [add?.direction, tasks, task]);
  const chosen = add && choices.some((row) => row.value === add.otherId);
  const stale = Boolean(remove && remove.graphVersion !== task.graphVersion);
  const canWrite = canEdit && !edits.busy;

  const addButton = (direction: Direction) => (
    <span className="tasks-relation-add" key={direction}>
      <Button
        ref={direction === "before" ? addBefore : addAfter}
        controlSize="compact"
        variant="ghost"
        aria-label={`添加${t.graph[direction]}`}
        icon={Plus}
        disabled={!canWrite}
        onClick={() => openAdd(direction)}
      >
        添加
      </Button>
    </span>
  );

  async function submitAdd() {
    if (!add?.open || !canWrite || !chosen) return;
    const [beforeId, afterId] = add.direction === "before" ? [add.otherId, task.id] : [task.id, add.otherId];
    if (await edits.run("add", beforeId, afterId, task.graphVersion)) close();
  }

  async function submitRemove() {
    if (!remove?.open || !canWrite || stale) return;
    if (await edits.run("remove", remove.beforeId, remove.afterId, remove.graphVersion)) {
      returnAfterRemove.current = remove.direction;
      close();
    }
  }

  return (
    <div data-testid="task-dependencies">
      <h3>依赖关系</h3>
      <div className="tasks-props">
        {directions.map((direction) => (
          <section key={direction} className="tasks-relation-row">
            <div className="tasks-detail-section-head">
              <strong>
                {t.graph[direction]} · {relatedIds[direction].length}
              </strong>
            </div>
            <div className="tasks-detail-relations">
              {relatedIds[direction].length ? (
                <ul>
                  {relatedIds[direction].map((id) => {
                    const related = byId?.get(id);
                    const title = related?.title ?? id;
                    const removable =
                      canEdit && (direction === "before" || (related && !related.readOnly && !related.recoveryProblem));
                    return (
                      <li key={id}>
                        <ContentButton variant="link" disabled={!related} onClick={() => onOpen(id)}>
                          <CornerDownRight size={14} aria-hidden />
                          <span>{title}</span>
                        </ContentButton>
                        <small>
                          {!related
                            ? "不可用"
                            : { completed: "已完成", ready: "可做", broken: "异常", waiting: "等待中" }[
                                related.readiness
                              ]}
                        </small>
                        {removable ? (
                          <IconButton
                            icon={X}
                            label={`移除关联 ${title}`}
                            disabled={!canWrite}
                            onClick={() => openRemove(direction, id, title)}
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {addButton(direction)}
            </div>
          </section>
        ))}
      </div>
      {add ? (
        <Dialog
          open={add.open}
          onClose={close}
          onClosed={() => setDialog(null)}
          title={`添加${t.graph[add.direction]}`}
          description={
            add.direction === "before"
              ? `所选任务完成后，「${task.title}」才可做。`
              : `「${task.title}」完成后，所选任务才可做。`
          }
          testId="detail-dependency-add"
          {...(!choices.length && { initialFocusRef: cancel })}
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
          {choices.length ? (
            <fieldset className="tasks-dependency-picker" disabled={edits.busy || !canEdit}>
              <Combobox
                label="选择任务"
                placeholder="按分类或标题搜索"
                options={choices}
                value={chosen ? add.otherId : ""}
                onChange={(otherId) =>
                  setDialog((current) => (current?.kind === "add" && current.open ? { ...current, otherId } : current))
                }
              />
            </fieldset>
          ) : (
            <p>没有可关联的任务</p>
          )}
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
          resolveReturnFocus={() =>
            returnAfterRemove.current === null
              ? null
              : (returnAfterRemove.current === "before" ? addBefore : addAfter).current
          }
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

import { randomUUID } from "node:crypto";
import { errors, HuhuError, newId, type TaskBatchChainInput, type TaskBatchMoveInput, type TaskBatchStatusInput, type TaskExecution, type TaskFolder, type TaskFolderCopyInput, type TaskOrigin } from "@huhu/contracts";
import { buildTaskBody, parseTaskBody, type Entity, type OpStep } from "@huhu/vault";
import type { z } from "zod";
import { findCycle, indexDependencies } from "../shared/dependency-index.js";
import { TASK_MUTATION_PREFIX } from "./task-recovery.js";
import type { TasksDeps, TasksService } from "./service.js";
import type { DependencySnapshot } from "./task-dependencies.js";

type BatchInput = z.infer<typeof TaskBatchStatusInput>;
type Selection = Pick<BatchInput, "tasks" | "expectedGraphVersion">;
export const taskStamp = (now: Date) => now.toISOString().replace(/\.\d{3}Z$/, "Z");

// NextTodo copy.ts at 6d9f9316: try the original title, then 副本, 副本 2 and so on.
function copyName(name: string, names: ReadonlySet<string>): string {
  if (!names.has(name)) return name;
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? `${name} 副本` : `${name} 副本 ${n}`;
    if (!names.has(candidate)) return candidate;
  }
}

export class TaskBatch {
  constructor(
    private readonly service: TasksService,
    private readonly d: TasksDeps,
  ) {}

  selected(input: Selection, graph: DependencySnapshot) {
    if (input.expectedGraphVersion !== undefined && input.expectedGraphVersion !== graph.graphVersion) throw errors.versionConflict(graph.graphVersion);
    if (new Set(input.tasks.map(({ id }) => id)).size !== input.tasks.length) throw errors.invalidInput("同一任务只能选择一次");
    const byId = new Map(graph.entities.map((entity) => [entity.id, entity]));
    return input.tasks.map(({ id, expectedVersion }) => {
      const entity = byId.get(id);
      if (!entity) throw errors.notFound(`task ${id} 不存在`);
      if (entity.version !== expectedVersion) throw new HuhuError("VERSION_CONFLICT", `任务 ${id} 已变更`, { details: { taskId: id, currentVersion: entity.version } });
      if (entity.readOnly) throw errors.invalidInput(`任务 ${id} 只读`);
      if (graph.recovery.all || graph.recovery.ids.has(id)) throw new HuhuError("WRITE_PARTIAL", `任务 ${id} 仍待恢复`);
      return entity;
    });
  }

  async publish(kind: string, steps: OpStep[], graphVersion?: string, beforeCommit?: () => void) {
    if (!steps.length) return;
    await this.d.repo.operations.run(`${TASK_MUTATION_PREFIX}${randomUUID()}`, kind, steps, {
      beforeCommit: () => {
        beforeCommit?.();
        if (graphVersion !== undefined) this.service.dependencies.assertVersion(graphVersion);
      },
      ...(beforeCommit && { beforePublish: beforeCommit }),
    });
    this.d.repo.onWritten?.(steps.map(({ path }) => path));
  }

  private batch(input: Selection, kind: string, prepare: (entities: Entity[], graph: DependencySnapshot) => { steps: OpStep[]; changedIds: string[]; afterCommit?: () => void }, beforeCommit?: () => void) {
    return this.service.dependencies.withWrite(() =>
      this.service.folders.withWrite(async () => {
        this.d.files.assertWritable();
        const graph = this.service.dependencies.snapshot();
        const result = prepare(this.selected(input, graph), graph);
        await this.publish(kind, result.steps, graph.graphVersion, beforeCommit);
        if (result.afterCommit) result.afterCommit();
        else for (const id of result.changedIds) this.d.publish("entity.changed", { kind: "task", id, op: "updated" });
        return { changedIds: result.changedIds, graphVersion: this.service.dependencies.snapshot().graphVersion };
      }),
    );
  }

  setStatus(input: BatchInput, beforeCommit?: () => void) {
    return this.batch(
      input,
      "tasks-batch-status",
      (entities, graph) => {
        const tree = this.service.folders.snapshot();
        const dtos = entities.map((entity) => this.service.project(entity, tree, graph));
        const waiting = dtos.filter((task) => input.status === "completed" && task.status === "open" && task.waitingReasons.length);
        if (waiting.length && !input.confirmEarlyCompletion) {
          throw new HuhuError("INVALID_INPUT", "批量完成包含等待中的任务", {
            details: { reason: "early_completion_required", waiting: waiting.map(({ id, waitingReasons }) => ({ id, reasons: waitingReasons })) },
          });
        }
        const changes = entities.flatMap((entity, index) => {
          const current = dtos[index]!;
          if (current.status === input.status) return [];
          const edit = this.service.statusEdit(entity, current, input.status);
          const { step } = this.d.repo.preparePatch(entity, edit.changes, edit.body);
          return [{ id: current.id, current, edit, step }];
        });
        return {
          steps: changes.map(({ step }) => step),
          changedIds: changes.map(({ id }) => id),
          afterCommit: () => {
            for (const { current, edit } of changes) this.service.publishStatus(current, input.status, edit.bump);
          },
        };
      },
      beforeCommit,
    );
  }

  move(input: z.infer<typeof TaskBatchMoveInput>, beforeCommit?: () => void) {
    return this.batch(
      input,
      "tasks-batch-move",
      (entities, graph) => {
        this.service.folders.snapshot().assertFolder(input.folderId);
        const affected = entities.filter(({ id }) => graph.board.index.byId.get(id)!.folderId !== input.folderId);
        const updatedAt = taskStamp(this.d.now());
        return { changedIds: affected.map(({ id }) => id), steps: affected.map((entity) => this.d.repo.preparePatch(entity, { folderId: input.folderId, updatedAt }).step) };
      },
      beforeCommit,
    );
  }

  chain(input: z.infer<typeof TaskBatchChainInput>, beforeCommit?: () => void) {
    return this.batch(
      input,
      "tasks-batch-chain",
      (entities, graph) => {
        const changed = new Map<string, string[]>();
        for (let i = 1; i < entities.length; i++) {
          const before = entities[i - 1]!.id;
          const after = entities[i]!.id;
          this.service.dependencies.assertEdge(graph, before, after);
          const ids = graph.board.index.before.get(after)!;
          if (!ids.includes(before)) changed.set(after, [...ids, before].sort());
        }
        const overlay = [...graph.board.index.byId.values()].map((n) => ({ ...n, prerequisiteIds: changed.get(n.id) ?? n.prerequisiteIds }));
        const cycle = findCycle(indexDependencies(overlay));
        if (cycle) throw new HuhuError("INVALID_INPUT", `任务依赖不能成环（${cycle.join(" → ")}）`, { details: { cycle } });
        const updatedAt = taskStamp(this.d.now());
        return {
          changedIds: [...changed.keys()],
          steps: entities.flatMap((entity) => {
            const prerequisiteIds = changed.get(entity.id);
            return prerequisiteIds ? [this.d.repo.preparePatch(entity, { prerequisiteIds, updatedAt }).step] : [];
          }),
        };
      },
      beforeCommit,
    );
  }

  copy(input: z.infer<typeof TaskFolderCopyInput>, origin: TaskOrigin, validateExecution: (execution: TaskExecution | null) => void, beforeCommit?: () => void) {
    return this.service.dependencies.withWrite(() =>
      this.service.folders.withWrite(async () => {
        this.d.files.assertWritable();
        const tree = this.service.folders.snapshot();
        if (input.expectedTreeVersion !== undefined && tree.treeVersion !== input.expectedTreeVersion) throw errors.versionConflict(tree.treeVersion ?? "");
        const source = tree.byId.get(input.folderId);
        if (!source) throw errors.notFound("源分类不存在");
        const parentId = input.parentId === undefined ? source.parentId : input.parentId;
        tree.assertFolder(parentId);
        const graph = this.service.dependencies.snapshot();
        const originals = tree.ordered.filter(({ id }) => tree.includes(source.id, id, true));
        const mappings = new Map(originals.map(({ id }) => [id, `folder-${randomUUID()}`]));
        const folderId = mappings.get(source.id)!;
        const siblings = tree.ordered.filter((folder) => folder.parentId === parentId);
        const names = new Set(siblings.map(({ name }) => name));
        const name = input.name ?? copyName(source.name, names);
        if (names.has(name)) throw errors.nameConflict(name);
        const at = this.d.now().toISOString();
        const lastOrder = siblings.at(-1)?.order ?? -1;
        const folders: TaskFolder[] = originals.map((folder) => ({
          ...folder,
          id: mappings.get(folder.id)!,
          parentId: folder.id === source.id ? parentId : mappings.get(folder.parentId!)!,
          ...(folder.id === source.id && { name, order: Math.min(Number.MAX_SAFE_INTEGER, lastOrder + 1) }),
          version: randomUUID(),
          createdAt: at,
          updatedAt: at,
        }));
        const affected = graph.entities.filter(({ id }) => mappings.has(graph.board.index.byId.get(id)?.folderId ?? ""));
        if (affected.some(({ id, readOnly }) => readOnly || graph.recovery.all || graph.recovery.ids.has(id))) throw new HuhuError("WRITE_PARTIAL", "源分类中有只读或待恢复任务");
        const taskIds = new Map(affected.map(({ id }) => [id, newId("task")]));
        const cycle = findCycle(
          indexDependencies(
            affected.map(({ id }) => {
              const node = graph.board.index.byId.get(id)!;
              return { ...node, prerequisiteIds: node.prerequisiteIds.filter((before) => taskIds.has(before)) };
            }),
          ),
        );
        if (cycle) throw new HuhuError("INVALID_INPUT", "源分类中的任务依赖存在循环", { details: { cycle } });
        const steps = affected.map((entity) => {
          const task = this.service.project(entity, tree, graph);
          const parsed = parseTaskBody(entity.body);
          if (parsed.task === null || parsed.problems.length) throw errors.invalidInput(`无法复制任务 ${task.id} 的正文`);
          const execution: TaskExecution | null = task.execution ? { ...task.execution, target: { mode: "new" } } : null;
          validateExecution(execution);
          return this.d.repo.prepareCreate(
            "task",
            {
              title: task.title,
              type: task.type,
              status: "open",
              completedAt: null,
              tags: task.tags,
              due: task.due,
              startAt: task.startAt,
              availableAt: task.availableAt ?? null,
              folderId: mappings.get(task.folderId!)!,
              order: task.order,
              prerequisiteIds: task.prerequisiteIds.flatMap((id) => taskIds.get(id) ?? []).sort(),
              origin,
              execution,
              inputRevision: 1,
              createdAt: taskStamp(new Date(at)),
              updatedAt: taskStamp(new Date(at)),
            },
            buildTaskBody(parsed.task),
            taskIds.get(task.id)!,
          ).step;
        });
        await this.publish("tasks-folders-copy", [...steps, this.service.folders.prepareWrite(tree, [...tree.ordered, ...folders])], graph.graphVersion, beforeCommit);
        for (const id of taskIds.values()) this.d.publish("entity.changed", { kind: "task", id, op: "created" });
        this.d.publish("entity.changed", { kind: "task-folder", id: folderId, op: "created" });
        return { folderId, treeVersion: this.service.folders.snapshot().treeVersion!, folderCount: folders.length, taskCount: taskIds.size };
      }),
    );
  }
}

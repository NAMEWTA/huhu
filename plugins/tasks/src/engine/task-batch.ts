import { randomUUID } from "node:crypto";
import {
  errors,
  HuhuError,
  isHuhuError,
  newId,
  type TaskBatchChainInput,
  type TaskBatchMoveInput,
  type TaskBatchReorderInput,
  type TaskBatchStatusInput,
  type TaskExecution,
  type TaskFolder,
  type TaskFolderCopyInput,
  type TaskOrigin,
} from "@huhu/contracts";
import { buildTaskBody, parseTaskBody, type Entity, type OpStep } from "@huhu/vault";
import type { z } from "zod";
import { compareTaskOrder } from "../shared/folders.js";
import { findCycle, indexDependencies, topologicalIds } from "../shared/dependency-index.js";
import { computeReadiness } from "../shared/task-board.js";
import { TASK_MUTATION_PREFIX } from "./task-recovery.js";
import type { TasksDeps, TasksService } from "./service.js";
import type { DependencySnapshot } from "./task-dependencies.js";

type BatchInput = z.infer<typeof TaskBatchStatusInput>;
type Selection = Pick<BatchInput, "tasks" | "expectedGraphVersion">;
type OrderValidation = (published: boolean) => void;
type CompletionValidation = (graph: DependencySnapshot, published: number) => void;
type BatchWrite = {
  steps: OpStep[];
  changedIds: string[];
  afterCommit?: () => void;
  validateOrder?: OrderValidation;
  validateCompletion?: CompletionValidation;
};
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

  selected(input: Selection, graph: DependencySnapshot, readSet = false) {
    if (input.expectedGraphVersion !== undefined && input.expectedGraphVersion !== graph.graphVersion)
      throw errors.versionConflict(graph.graphVersion);
    if (new Set(input.tasks.map(({ id }) => id)).size !== input.tasks.length)
      throw errors.invalidInput("同一任务只能选择一次");
    const byId = new Map(graph.entities.map((entity) => [entity.id, entity]));
    return input.tasks.map(({ id, expectedVersion }) => {
      const entity = byId.get(id);
      if (!entity) throw errors.notFound(`task ${id} 不存在`);
      if (entity.version !== expectedVersion)
        throw new HuhuError("VERSION_CONFLICT", `任务 ${id} 已变更`, {
          details: { taskId: id, currentVersion: entity.version },
        });
      if (!readSet) this.assertWritable(entity, graph);
      return entity;
    });
  }

  private assertWritable(entity: Entity, graph: DependencySnapshot) {
    if (entity.readOnly) throw errors.invalidInput(`任务 ${entity.id} 只读`);
    if (graph.recovery.all || graph.recovery.ids.has(entity.id))
      throw new HuhuError("WRITE_PARTIAL", `任务 ${entity.id} 仍待恢复`);
  }

  async publish(
    kind: string,
    steps: OpStep[],
    graphVersion?: string,
    beforeCommit?: () => void,
    validateOrder?: OrderValidation,
    validateCompletion?: CompletionValidation,
  ) {
    if (!steps.length) return;
    let finalConflict: unknown;
    const check = (published: number) => {
      try {
        if (validateCompletion || (published === 0 && graphVersion !== undefined)) {
          const live = this.service.dependencies.snapshotForWrite();
          if (graphVersion !== undefined) this.service.dependencies.assertSnapshotVersion(live, graphVersion);
          validateCompletion?.(live, published);
        }
        if (published === 0 || published === steps.length) validateOrder?.(published === steps.length);
      } catch (failure) {
        finalConflict = failure;
        throw failure;
      }
    };
    try {
      await this.d.repo.operations.run(`${TASK_MUTATION_PREFIX}${randomUUID()}`, kind, steps, {
        beforeCommit: () => {
          beforeCommit?.();
          check(0);
        },
        ...(beforeCommit || validateCompletion
          ? {
              beforePublish: (i: number) => {
                beforeCommit?.();
                if (validateCompletion) check(i);
              },
            }
          : {}),
        ...((validateOrder || validateCompletion) && { beforeFinalize: () => check(steps.length) }),
      });
    } catch (failure) {
      if (
        isHuhuError(finalConflict) &&
        (finalConflict.code === "VERSION_CONFLICT" ||
          finalConflict.details?.["reason"] === "early_completion_required") &&
        isHuhuError(failure) &&
        failure.details?.["state"] === "rolled_back"
      )
        throw finalConflict;
      throw failure;
    }
    this.d.repo.onWritten?.(steps.map(({ path }) => path));
  }

  private batch(
    input: Selection,
    kind: string,
    prepare: (entities: Entity[], graph: DependencySnapshot) => BatchWrite,
    beforeCommit?: () => void,
    readSet = false,
  ) {
    return this.service.dependencies.withWrite(() =>
      this.service.folders.withWrite(async () => {
        this.d.files.assertWritable();
        const graph = this.service.dependencies.snapshotForWrite();
        const result = prepare(this.selected(input, graph, readSet), graph);
        await this.publish(
          kind,
          result.steps,
          graph.graphVersion,
          beforeCommit,
          result.validateOrder,
          result.validateCompletion,
        );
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
        const checkWaiting = (board: ReadonlyMap<string, { waitingReasons: string[] }>) => {
          const waiting = dtos.flatMap(({ id, status }) => {
            const reasons = board.get(id)!.waitingReasons;
            return input.status === "completed" && status === "open" && reasons.length ? [{ id, reasons }] : [];
          });
          const confirmed = new Map(input.confirmedEarlyTasks?.map(({ id, reasons }) => [id, new Set(reasons)]));
          if (
            waiting.length !== confirmed.size ||
            waiting.some(({ id, reasons }) => {
              const disclosed = confirmed.get(id);
              return (
                !disclosed ||
                disclosed.size !== new Set(reasons).size ||
                reasons.some((reason) => !disclosed.has(reason))
              );
            })
          ) {
            throw new HuhuError("INVALID_INPUT", "批量完成包含等待中的任务", {
              details: { reason: "early_completion_required", waiting },
            });
          }
        };
        checkWaiting(graph.board.byId);
        const changes = entities.flatMap((entity, index) => {
          const current = dtos[index]!;
          if (current.status === input.status) return [];
          const edit = this.service.statusEdit(entity, current, input.status);
          const { step, entity: next } = this.d.repo.preparePatch(entity, edit.changes, edit.body);
          return [{ id: current.id, current, edit, step, next }];
        });
        return {
          steps: changes.map(({ step }) => step),
          changedIds: changes.map(({ id }) => id),
          ...(input.status === "completed" && {
            validateCompletion: (live: DependencySnapshot, published: number) => {
              const expected = new Map(entities.map((e) => [e.id, e]));
              for (const { id, next } of changes.slice(0, published)) expected.set(id, next);
              const current = new Map(live.entities.map((e) => [e.id, e]));
              for (const [id, entity] of expected) {
                const task = current.get(id);
                if (task?.version !== entity.version || task.path !== entity.path)
                  throw errors.versionConflict(live.graphVersion);
              }
              // 本批已落盘的前置仍按用户确认时的状态参与判断，其他任务使用当前状态。
              const index = indexDependencies(
                [...live.board.index.byId.values()].map((node) =>
                  expected.has(node.id) ? graph.board.index.byId.get(node.id)! : node,
                ),
              );
              checkWaiting(computeReadiness(index, topologicalIds(index)));
            },
          }),
          afterCommit: () => {
            for (const { current, edit } of changes) this.service.publishStatus(current, input.status, edit.bump);
          },
        };
      },
      beforeCommit,
    );
  }

  private orderChanges(
    graph: DependencySnapshot,
    folderId: string | null,
    readSet: Entity[],
    updates: { entity: Entity; order: number; folderId?: string | null }[],
    openOnly: boolean,
  ): BatchWrite {
    const updatedAt = taskStamp(this.d.now());
    const changes = updates.map(({ entity, order, ...placement }) => {
      this.assertWritable(entity, graph);
      return this.d.repo.preparePatch(entity, { ...placement, order, updatedAt });
    });
    const changedVersions = new Map(changes.map(({ entity }) => [entity.id, entity.version]));
    return {
      changedIds: [...changedVersions.keys()],
      steps: changes.map(({ step }) => step),
      validateOrder: (published) => {
        this.service.folders.snapshot().assertFolder(folderId);
        const expected = new Map(
          readSet.map((entity) => [
            entity.id,
            (published ? changedVersions.get(entity.id) : undefined) ?? entity.version,
          ]),
        );
        const current = this.d.repo.list("task");
        const byId = new Map(current.map((entity) => [entity.id, entity.version]));
        for (const [id, version] of expected) {
          if (byId.get(id) !== version)
            throw new HuhuError("VERSION_CONFLICT", "顺序相关任务已变更，请刷新后重试", { details: { taskId: id } });
        }
        if (
          current.some(
            ({ id, data }) =>
              (data["folderId"] ?? null) === folderId && (!openOnly || data["status"] === "open") && !expected.has(id),
          )
        ) {
          throw new HuhuError("VERSION_CONFLICT", "分类中的任务范围已变化，请刷新后重试");
        }
      },
    };
  }

  move(input: z.infer<typeof TaskBatchMoveInput>, beforeCommit?: () => void) {
    return this.batch(
      input,
      "tasks-batch-move",
      (entities, graph) => {
        this.service.folders.snapshot().assertFolder(input.folderId);
        const target = graph.entities.filter(({ id }) => graph.board.index.byId.get(id)!.folderId === input.folderId);
        const affected = entities.filter(({ id }) => graph.board.index.byId.get(id)!.folderId !== input.folderId);
        const last = target.reduce((order, { id }) => Math.max(order, graph.board.index.byId.get(id)!.order), -1);
        if (affected.length > Number.MAX_SAFE_INTEGER - last) throw errors.invalidInput("目标分类的顺序数值已达上限");
        return this.orderChanges(
          graph,
          input.folderId,
          [...target, ...affected],
          affected.map((entity, index) => ({ entity, folderId: input.folderId, order: last + index + 1 })),
          false,
        );
      },
      beforeCommit,
    );
  }

  reorder(input: z.infer<typeof TaskBatchReorderInput>, beforeCommit?: () => void) {
    return this.batch(
      input,
      "tasks-batch-reorder",
      (entities, graph) => {
        this.service.folders.snapshot().assertFolder(input.folderId);
        const node = (id: string) => graph.board.index.byId.get(id)!;
        const current = graph.entities
          .filter(({ id }) => node(id).folderId === input.folderId && node(id).status === "open")
          .sort((a, b) => compareTaskOrder(node(a.id), node(b.id)));
        const requested = new Set(entities.map(({ id }) => id));
        if (current.length !== requested.size || current.some(({ id }) => !requested.has(id)))
          throw new HuhuError("VERSION_CONFLICT", "分类中的未完成任务已变化，请刷新后重试");
        const position = entities.findIndex(({ id }) => id === input.movedId);
        const moved = entities[position];
        if (!moved) throw errors.invalidInput("移动项必须出现在排序列表中");
        if (current.every(({ id }, index) => id === entities[index]?.id)) return { steps: [], changedIds: [] };
        const above = entities[position - 1];
        const below = entities[position + 1];
        const lower = above ? node(above.id).order : -1;
        const upper = below ? node(below.id).order : Number.MAX_SAFE_INTEGER;
        const gap = upper - lower;
        const unchanged = current.filter(({ id }) => id !== moved.id);
        const onlyMoved = entities
          .filter(({ id }) => id !== moved.id)
          .every(({ id }, index) => id === unchanged[index]?.id);
        const updates =
          onlyMoved && gap > 1
            ? [{ entity: moved, order: lower + Math.min(1024, Math.floor(gap / 2)) }]
            : entities
                .map((entity, index) => ({ entity, order: (index + 1) * 1024 }))
                .filter(({ entity, order }) => node(entity.id).order !== order);
        return this.orderChanges(graph, input.folderId, entities, updates, true);
      },
      beforeCommit,
      true,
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
        const overlay = [...graph.board.index.byId.values()].map((n) => ({
          ...n,
          prerequisiteIds: changed.get(n.id) ?? n.prerequisiteIds,
        }));
        const cycle = findCycle(indexDependencies(overlay));
        if (cycle)
          throw new HuhuError("INVALID_INPUT", `任务依赖不能成环（${cycle.join(" → ")}）`, { details: { cycle } });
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

  copy(
    input: z.infer<typeof TaskFolderCopyInput>,
    origin: TaskOrigin,
    validateExecution: (execution: TaskExecution | null) => void,
    beforeCommit?: () => void,
  ) {
    return this.service.dependencies.withWrite(() =>
      this.service.folders.withWrite(async () => {
        this.d.files.assertWritable();
        const tree = this.service.folders.snapshot();
        if (input.expectedTreeVersion !== undefined && tree.treeVersion !== input.expectedTreeVersion)
          throw errors.versionConflict(tree.treeVersion ?? "");
        const source = tree.byId.get(input.folderId);
        if (!source) throw errors.notFound("源分类不存在");
        const parentId = input.parentId === undefined ? source.parentId : input.parentId;
        tree.assertFolder(parentId);
        const graph = this.service.dependencies.snapshotForWrite();
        const originals = tree.ordered.filter(({ id }) => tree.includes(source.id, id, true));
        let nextColorSlot = tree.nextColorSlot;
        const mappings = new Map(originals.map(({ id }) => [id, `folder-${randomUUID()}`]));
        const folderId = mappings.get(source.id)!;
        const siblings = tree.ordered.filter((folder) => folder.parentId === parentId);
        const names = new Set(siblings.map(({ name }) => name));
        const name = input.name ?? copyName(source.name, names);
        if (names.has(name)) throw errors.nameConflict(name);
        const at = this.d.now().toISOString();
        const beforeId = parentId === source.parentId ? (siblings[siblings.indexOf(source) + 1]?.id ?? null) : null;
        const { folders: orderedFolders } = this.service.folders.place(
          tree,
          {
            ...source,
            id: folderId,
            parentId,
            name,
            colorSlot: nextColorSlot++,
            version: randomUUID(),
            createdAt: at,
            updatedAt: at,
          },
          { beforeId },
          at,
        );
        const nested: TaskFolder[] = originals
          .filter(({ id }) => id !== source.id)
          .map((folder) => ({
            ...folder,
            id: mappings.get(folder.id)!,
            parentId: mappings.get(folder.parentId!)!,
            colorSlot: nextColorSlot++,
            version: randomUUID(),
            createdAt: at,
            updatedAt: at,
          }));
        const affected = graph.entities.filter(({ id }) =>
          mappings.has(graph.board.index.byId.get(id)?.folderId ?? ""),
        );
        if (affected.some(({ id, readOnly }) => readOnly || graph.recovery.all || graph.recovery.ids.has(id)))
          throw new HuhuError("WRITE_PARTIAL", "源分类中有只读或待恢复任务");
        const taskIds = new Map(affected.map(({ id }) => [id, newId("task")]));
        const copyGraph = indexDependencies(
          affected.map(({ id }) => {
            const node = graph.board.index.byId.get(id)!;
            return { ...node, prerequisiteIds: node.prerequisiteIds.filter((before) => taskIds.has(before)) };
          }),
        );
        const cycle = findCycle(copyGraph);
        if (cycle) throw new HuhuError("INVALID_INPUT", "源分类中的任务依赖存在循环", { details: { cycle } });
        const affectedById = new Map(affected.map((entity) => [entity.id, entity]));
        // A recoverable publication prefix must contain each copied prerequisite before its dependents.
        const steps = topologicalIds(copyGraph).map((id) => {
          const entity = affectedById.get(id)!;
          const task = this.service.project(entity, tree, graph);
          const parsed = parseTaskBody(entity.body);
          if (parsed.task === null || parsed.problems.length)
            throw errors.invalidInput(`无法复制任务 ${task.id} 的正文`);
          const execution: TaskExecution | null =
            task.execution && !task.execution.spaceId?.startsWith("space-task")
              ? { ...task.execution, target: { mode: "new" } }
              : null;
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
        await this.publish(
          "tasks-folders-copy",
          [...steps, this.service.folders.prepareWrite(tree, [...orderedFolders, ...nested], nextColorSlot)],
          graph.graphVersion,
          beforeCommit,
        );
        for (const id of taskIds.values()) this.d.publish("entity.changed", { kind: "task", id, op: "created" });
        this.d.publish("entity.changed", { kind: "task-folder", id: folderId, op: "created" });
        return {
          folderId,
          name,
          treeVersion: this.service.folders.snapshot().treeVersion!,
          folderCount: originals.length,
          taskCount: taskIds.size,
        };
      }),
    );
  }
}

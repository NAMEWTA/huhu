import { realpathSync } from "node:fs";
import { errors, HuhuError, TaskPrerequisiteIdsSchema, TaskStartAtSchema, type TaskDependencyEditSchema } from "@huhu/contracts";
import { idFromFilename, parseTaskBody, versionOf, type Entity, type SemanticRepository } from "@huhu/vault";
import type { z } from "zod";
import { wouldCreateCycle, type TaskGraphNode } from "../shared/dependency-index.js";
import { computeTaskBoard } from "../shared/task-board.js";
import { WriteQueue } from "./write-queue.js";
import { TaskRecovery, TASK_RECOVERY_PROBLEM } from "./task-recovery.js";

const graphWrites = new WriteQueue();
const unpublishedOrder = new Map<string, DependencySnapshot>();

export function taskGraphKey(root: string): string {
  const key = realpathSync(root);
  return process.platform === "win32" ? key.toLowerCase() : key;
}

export function withTaskGraphWrite<T>(key: string, write: () => Promise<T>): Promise<T> {
  return graphWrites.run(key, write);
}

function node(entity: Entity): TaskGraphNode {
  const { data, id, readOnly, body } = entity;
  const prerequisites = TaskPrerequisiteIdsSchema.safeParse(data["prerequisiteIds"] ?? []);
  const start = TaskStartAtSchema.nullable().safeParse(data["startAt"] ?? null);
  const problem = readOnly ? "无法验证更新版本的任务文件" : parseTaskBody(body).problems.length ? "任务文件的结构有问题" : null;
  return {
    id,
    title: typeof data["title"] === "string" ? data["title"] : id,
    status: data["status"] === "completed" ? "completed" : "open",
    completedAt: typeof data["completedAt"] === "string" ? data["completedAt"] : null,
    due: typeof data["due"] === "string" ? data["due"] : null,
    startAt: start.success ? start.data : null,
    folderId: typeof data["folderId"] === "string" ? data["folderId"] : null,
    order: typeof data["order"] === "number" ? data["order"] : 0,
    prerequisiteIds: prerequisites.success ? prerequisites.data : [],
    ...(problem && { problem }),
  };
}
export type DependencyEdit = z.infer<typeof TaskDependencyEditSchema>;

export class TaskDependencies {
  private readonly key: string;

  constructor(
    root: string,
    private readonly repo: SemanticRepository,
    private readonly clock: () => Date,
    private readonly zone: () => string,
    private readonly recovery: TaskRecovery,
  ) {
    this.key = taskGraphKey(root);
  }

  withWrite<T>(write: () => Promise<T>): Promise<T> {
    return withTaskGraphWrite(this.key, write);
  }

  drainWrites() {
    return graphWrites.drain(this.key);
  }

  /** Readers keep the prior projection until the order transaction commits or rolls back. */
  async publishOrder<T>(snapshot: DependencySnapshot, write: () => Promise<T>): Promise<T> {
    unpublishedOrder.set(this.key, snapshot);
    try {
      return await write();
    } finally {
      unpublishedOrder.delete(this.key);
    }
  }

  publishedEntities() {
    return unpublishedOrder.get(this.key)?.entities ?? this.repo.list("task");
  }

  snapshot(now = this.clock()): DependencySnapshot {
    return unpublishedOrder.get(this.key) ?? this.readSnapshot(now);
  }

  private readSnapshot(now: Date) {
    const entities = this.repo.list("task");
    const nodes = entities.map(node);
    const unavailable = this.repo
      .problemList()
      .filter(({ kind }) => kind === "task")
      .map(({ path }) => idFromFilename(path))
      .filter((id): id is string => id !== null)
      .sort();
    const structure = nodes.map((entry) => [entry.id, entry.prerequisiteIds, entry.folderId, entry.startAt, entry.problem ?? null]).sort(([a], [b]) => String(a).localeCompare(String(b)));
    const graphVersion = versionOf(Buffer.from(JSON.stringify([structure, unavailable])));
    const recovery = this.recovery.frozen();
    const projected = nodes.map((entry) => (recovery.all || recovery.ids.has(entry.id) ? { ...entry, problem: TASK_RECOVERY_PROBLEM } : entry));
    return { entities, graphVersion, recovery, board: computeTaskBoard(projected, now, this.zone()) };
  }

  assertVersion(expected: string): void {
    const { graphVersion } = this.readSnapshot(this.clock());
    if (graphVersion !== expected) throw errors.versionConflict(graphVersion);
  }

  assertPrerequisite(snapshot: DependencySnapshot, id: string): void {
    const entry = snapshot.board.index.byId.get(id);
    if (!entry) throw errors.invalidInput(`前置任务不存在或无法读取（${id}）`, { taskId: id });
    if (snapshot.board.byId.get(id)?.dependencyProblems.length) throw errors.invalidInput(`前置任务有依赖或文件问题（${id}）`, { taskId: id });
  }

  assertEdge(snapshot: DependencySnapshot, beforeId: string, afterId: string): void {
    const cycle = wouldCreateCycle(snapshot.board.index, beforeId, afterId);
    if (cycle) throw new HuhuError("INVALID_INPUT", `任务依赖不能成环（${cycle.join(" → ")}）`, { details: { cycle } });
    this.assertPrerequisite(snapshot, beforeId);
    const after = snapshot.board.index.byId.get(afterId);
    if (!after || after.problem) throw errors.invalidInput(`后续任务不存在或文件无效（${afterId}）`, { taskId: afterId });
  }
}

export type DependencySnapshot = ReturnType<TaskDependencies["readSnapshot"]>;

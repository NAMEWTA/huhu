import { realpathSync } from "node:fs";
import { errors, HuhuError, TaskPrerequisiteIdsSchema, type TaskDependencyEditSchema } from "@huhu/contracts";
import {
  idFromFilename,
  parseTaskBody,
  versionOf,
  type Entity,
  type Problem,
  type SemanticRepository,
  type TaskRegions,
} from "@huhu/vault";
import type { z } from "zod";
import { wouldCreateCycle, type TaskGraphNode } from "../shared/dependency-index.js";
import { computeTaskBoard } from "../shared/task-board.js";
import { todayIn } from "../shared/categories.js";
import { WriteQueue } from "../shared/write-queue.js";
import { TaskRecovery, TASK_RECOVERY_PROBLEM } from "./task-recovery.js";

const graphWrites = new WriteQueue();

export function taskGraphKey(root: string): string {
  const key = realpathSync(root);
  return process.platform === "win32" ? key.toLowerCase() : key;
}

export function withTaskGraphWrite<T>(key: string, write: () => Promise<T>): Promise<T> {
  return graphWrites.run(key, write);
}

function node(entity: Entity, parsedBodies: Map<string, TaskRegions> | undefined): TaskGraphNode {
  const { data, id, readOnly, body } = entity;
  const prerequisites = TaskPrerequisiteIdsSchema.safeParse(data["prerequisiteIds"] ?? []);
  const parsed = readOnly ? undefined : parseTaskBody(body);
  if (parsed) parsedBodies?.set(id, parsed);
  const problem = readOnly ? "无法验证更新版本的任务文件" : parsed?.problems.length ? "任务文件的结构有问题" : null;
  return {
    id,
    title: typeof data["title"] === "string" ? data["title"] : id,
    status: data["status"] === "completed" ? "completed" : "open",
    completedAt: typeof data["completedAt"] === "string" ? data["completedAt"] : null,
    due: typeof data["due"] === "string" ? data["due"] : null,
    folderId: typeof data["folderId"] === "string" ? data["folderId"] : null,
    order: typeof data["order"] === "number" ? data["order"] : 0,
    prerequisiteIds: prerequisites.success ? prerequisites.data : [],
    ...(problem && { problem }),
  };
}
export type DependencyEdit = z.infer<typeof TaskDependencyEditSchema>;

export function problemReferencesTask(problem: Problem, id: string) {
  return problem.kind === "task" && (problem.entityId === id || idFromFilename(problem.path) === id);
}

export class TaskDependencies {
  private readonly key: string;
  /** Private detail projection only; verified and writable snapshots never use these references. */
  private readProjection:
    | {
        generation: symbol;
        today: string;
        zone: string;
        recoveryKey: string;
        model: { entities: Entity[]; problems: Problem[] };
        graph: DependencySnapshot;
        byId: Map<string, Entity>;
      }
    | undefined;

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

  listEntities(graph?: DependencySnapshot) {
    return this.recovery.displayEntities(graph?.entities ?? this.repo.list("task"), graph?.recovery);
  }

  snapshot(now = this.clock(), parsedBodies?: Map<string, TaskRegions>, mode: "read" | "verify" = "read") {
    const model = this.repo.snapshotKind("task", mode);
    return this.projectSnapshot(model, now, this.zone(), this.recovery.frozen(), parsedBodies);
  }

  private projectSnapshot(
    { entities, problems }: { entities: Entity[]; problems: Problem[] },
    now: Date,
    zone: string,
    recovery: ReturnType<TaskRecovery["frozen"]>,
    parsedBodies?: Map<string, TaskRegions>,
  ) {
    const nodes = entities.map((entity) => node(entity, parsedBodies));
    const unavailable = problems
      .map(({ path, code, entityId }) => [path, code, entityId ?? idFromFilename(path)])
      .sort();
    const structure = nodes
      .map((entry) => [entry.id, entry.prerequisiteIds, entry.folderId, entry.problem ?? null])
      .sort(([a], [b]) => String(a).localeCompare(String(b)));
    const graphVersion = versionOf(Buffer.from(JSON.stringify([structure, unavailable])));
    const projected = nodes.map((entry) =>
      recovery.all || recovery.ids.has(entry.id) ? { ...entry, problem: TASK_RECOVERY_PROBLEM } : entry,
    );
    return { entities, problems, graphVersion, recovery, board: computeTaskBoard(projected, now, zone) };
  }

  /** Recompute the heavy immutable detail graph only when its inputs changed.
   *  Recovery receipts and the Vault calendar day are re-read on every call, even with warm task contents. */
  readProjected<T>(id: string, project: (entity: Entity, graph: DependencySnapshot) => T): T {
    const previous = this.readProjection;
    const { generation, snapshot } = this.repo.snapshotKindIfChanged("task", previous?.generation, id);
    const now = this.clock();
    const zone = this.zone();
    const today = todayIn(zone, now);
    // Do not memoize a recovery decision: deletion receipts can change without a task file changing.
    const recovery = this.recovery.frozen();
    const recoveryKey = JSON.stringify([recovery.all, [...recovery.ids].sort(), [...recovery.orderRecoveryIds].sort()]);
    let active = previous;
    if (
      !active ||
      active.generation !== generation ||
      active.today !== today ||
      active.zone !== zone ||
      active.recoveryKey !== recoveryKey
    ) {
      const model = snapshot ?? (previous?.generation === generation ? previous.model : undefined);
      if (!model) throw new HuhuError("INTERNAL", "无法核实当前任务读模型");
      active = {
        generation,
        today,
        zone,
        recoveryKey,
        model,
        graph: this.projectSnapshot(model, now, zone, recovery),
        byId: new Map(model.entities.map((entity) => [entity.id, entity])),
      };
      this.readProjection = active;
    }
    const entity = active.byId.get(id);
    if (!entity) throw errors.notFound(`task ${id} 不存在`);
    // A consumer can mutate its returned DTO without mutating this cache; the fresh recovery evidence is used for the DTO.
    return structuredClone(project(entity, { ...active.graph, recovery }));
  }

  snapshotForWrite() {
    return this.snapshot(this.clock(), undefined, "verify");
  }

  assertVersion(expected: string): void {
    this.assertSnapshotVersion(this.snapshotForWrite(), expected);
  }

  assertSnapshotVersion({ graphVersion }: DependencySnapshot, expected: string): void {
    if (graphVersion !== expected) throw errors.versionConflict(graphVersion);
  }

  assertPrerequisite(snapshot: DependencySnapshot, id: string): void {
    const entry = snapshot.board.index.byId.get(id);
    if (!entry) throw errors.invalidInput(`前置任务不存在或无法读取（${id}）`, { taskId: id });
    if (snapshot.board.byId.get(id)?.dependencyProblems.length)
      throw errors.invalidInput(`前置任务有依赖或文件问题（${id}）`, { taskId: id });
  }

  assertEdge(snapshot: DependencySnapshot, beforeId: string, afterId: string): void {
    const cycle = wouldCreateCycle(snapshot.board.index, beforeId, afterId);
    if (cycle) throw new HuhuError("INVALID_INPUT", `任务依赖不能成环（${cycle.join(" → ")}）`, { details: { cycle } });
    this.assertPrerequisite(snapshot, beforeId);
    const after = snapshot.board.index.byId.get(afterId);
    if (!after || after.problem)
      throw errors.invalidInput(`后续任务不存在或文件无效（${afterId}）`, { taskId: afterId });
  }
}

export type DependencySnapshot = ReturnType<TaskDependencies["snapshot"]>;

import { createHash, randomUUID } from "node:crypto";
import {
  errors,
  HuhuError,
  isHuhuError,
  SystemDeletionResult,
  type TaskBatchDeleteInput,
  type TaskDeletionResumeInput,
  type TaskDeletionResult,
  type TaskFolderDeleteInput,
  type TaskFolderDeletePreviewResult,
} from "@huhu/contracts";
import { type DeletionOptions, type Entity } from "@huhu/vault";
import type { z } from "zod";
import {
  TASK_MUTATION_PREFIX,
  deletionNeedsAttention,
  type TaskDeleteItem,
  type TaskDeleteRecord,
  type TaskRecovery,
} from "./task-recovery.js";
import type { TasksDeps, TasksService } from "./service.js";
import { type DependencySnapshot } from "./task-dependencies.js";
import { assertDeletionCurrent, readDeletionEvidence, TaskDeletionSteps } from "./task-deletion-steps.js";

type Resume = z.infer<typeof TaskDeletionResumeInput>;
type FolderDelete = z.infer<typeof TaskFolderDeleteInput>;
type BatchDelete = z.infer<typeof TaskBatchDeleteInput>;
type Result = z.infer<typeof TaskDeletionResult>;
type Stored = { record: TaskDeleteRecord; version: string };
const ownerKey = (owner: string) => createHash("sha256").update(owner).digest("hex");

function taskItem(entity: Entity, expectedVersion = entity.version): TaskDeleteItem {
  return {
    id: entity.id,
    path: entity.path,
    title: String(entity.data["title"]),
    expectedVersion,
    phase: "pending",
    cleaned: false,
    dependents: [],
    retireTemplate: (entity.data["origin"] as { kind?: string } | undefined)?.kind === "automation",
  };
}

export class TaskDeletion {
  private readonly steps: TaskDeletionSteps;
  constructor(
    private readonly service: TasksService,
    private readonly d: TasksDeps,
    private readonly journal: TaskRecovery,
  ) {
    this.steps = new TaskDeletionSteps(service, d);
  }

  preview(
    folderId: string,
    suppliedTree?: ReturnType<TasksService["folders"]["snapshot"]>,
    suppliedGraph?: DependencySnapshot,
    signal?: AbortSignal,
  ): z.infer<typeof TaskFolderDeletePreviewResult> {
    const { tree, graph } = this.previewEvidence(
      () => ({
        tree: suppliedTree ?? this.service.folders.snapshot(),
        graph: suppliedGraph ?? this.service.dependencies.snapshotForWrite(),
      }),
      signal,
    );
    tree.assertFolder(folderId);
    const folderIds = tree.ordered.filter(({ id }) => tree.includes(folderId, id, true)).map(({ id }) => id);
    const folders = new Set(folderIds);
    this.previewEvidence(() => this.steps.assertFolderDeclarations(folders, graph), signal);
    const tasks = graph.entities
      .filter(({ id }) => folders.has(graph.board.index.byId.get(id)?.folderId ?? ""))
      .map(({ id, version, path, data }) => ({ id, expectedVersion: version, path, title: String(data["title"]) }));
    const ids = new Set(tasks.map(({ id }) => id));
    const crossingEdges = graph.board.index.edges.filter(([before, after]) => ids.has(before) !== ids.has(after));
    return {
      folderIds,
      tasks,
      crossingEdges,
      folderCount: folderIds.length,
      taskCount: tasks.length,
      crossingEdgeCount: crossingEdges.length,
      treeVersion: tree.treeVersion,
      graphVersion: graph.graphVersion,
    };
  }

  private previewEvidence<T>(read: () => T, signal?: AbortSignal): T {
    return readDeletionEvidence(read, "无法核实分类删除范围，请检查任务文件后重新预览", signal);
  }

  private run<T>(work: () => Promise<T>) {
    return this.service.dependencies.withWrite(() =>
      this.service.folders.withWrite(async () => {
        this.d.files.assertWritable();
        return work();
      }),
    );
  }

  private async start(
    kind: TaskDeleteRecord["kind"],
    items: TaskDeleteItem[],
    graph: DependencySnapshot,
    options: DeletionOptions,
    folder?: ReturnType<TaskDeletion["preview"]>,
  ): Promise<Stored> {
    assertDeletionCurrent(options);
    if (graph.recovery.all || items.some(({ id }) => graph.recovery.ids.has(id)))
      throw new HuhuError("WRITE_PARTIAL", "所选任务仍在删除或写入恢复中");
    const ids = new Set(items.map(({ id }) => id));
    const relatedIds = new Set(
      graph.board.index.edges.filter(([before, after]) => ids.has(before) || ids.has(after)).flat(),
    );
    const record: TaskDeleteRecord = {
      id: randomUUID(),
      owner: ownerKey(options.owner),
      kind,
      folderId: folder?.folderIds[0] ?? null,
      folderIds: folder?.folderIds ?? [],
      treeVersion: folder?.treeVersion ?? null,
      foldersRemoved: [],
      items,
      relatedIds: [...relatedIds],
    };
    this.steps.rememberDependents(record, items, graph);
    return { record, version: await this.journal.save(record, null) };
  }

  folder(input: FolderDelete, options: DeletionOptions) {
    return this.run(async () => {
      const tree = this.service.folders.snapshot();
      if (tree.treeVersion !== input.expectedTreeVersion) throw errors.versionConflict(tree.treeVersion ?? "");
      const graph = this.service.dependencies.snapshotForWrite();
      if (input.expectedGraphVersion !== graph.graphVersion) throw errors.versionConflict(graph.graphVersion);
      const plan = this.preview(input.folderId, tree, graph, options.signal);
      const versions = new Map(input.tasks.map(({ id, expectedVersion }) => [id, expectedVersion]));
      if (input.tasks.length !== plan.tasks.length || plan.tasks.some(({ id }) => !versions.has(id)))
        throw errors.versionConflict(graph.graphVersion);
      const items = graph.entities
        .filter(({ id }) => versions.has(id))
        .map((entity) => taskItem(entity, versions.get(entity.id)!));
      return this.advance(await this.start("folder", items, graph, options, plan), options, input.confirmations);
    });
  }

  batch(input: BatchDelete, options: DeletionOptions) {
    return this.run(async () => {
      const graph = this.service.dependencies.snapshotForWrite();
      if (input.expectedGraphVersion !== undefined && input.expectedGraphVersion !== graph.graphVersion)
        throw errors.versionConflict(graph.graphVersion);
      if (new Set(input.tasks.map(({ id }) => id)).size !== input.tasks.length)
        throw errors.invalidInput("同一任务只能选择一次");
      const byId = new Map(graph.entities.map((entity) => [entity.id, entity]));
      const items = input.tasks.map(({ id, expectedVersion }) => {
        const entity = byId.get(id);
        if (!entity) throw errors.notFound(`task ${id} 不存在`);
        return taskItem(entity, expectedVersion);
      });
      return this.advance(await this.start("batch", items, graph, options), options, input.confirmations);
    });
  }

  single(id: string, options: DeletionOptions) {
    return this.run(async () => {
      const graph = this.service.dependencies.snapshotForWrite();
      const entity = graph.entities.find((entry) => entry.id === id);
      const previous = this.journal
        .list()
        .find(
          ({ record }) =>
            record.kind === "single" &&
            record.owner === ownerKey(options.owner) &&
            record.items.some(
              (item) =>
                item.id === id &&
                (!entity || item.expectedVersion === entity.version) &&
                item.result?.status !== "conflict",
            ),
        );
      if (!entity && !previous) throw errors.notFound(`task ${id} 不存在`);
      if (options.expectedVersion !== undefined && entity && options.expectedVersion !== entity.version)
        throw errors.versionConflict(entity.version);
      if (entity?.readOnly) throw errors.invalidInput("只读任务无法删除");
      const saved = previous ?? (await this.start("single", [taskItem(entity!)], graph, options));
      const result = await this.advance(
        saved,
        options,
        options.confirmation ? [{ id, confirmation: options.confirmation }] : undefined,
      );
      const outcome = result.items[0]!.result;
      if (result.state === "needs_attention")
        throw new HuhuError("WRITE_PARTIAL", "删除仍待核实", { details: { deletionId: result.operationId, outcome } });
      const parsed = SystemDeletionResult.safeParse(outcome);
      if (parsed.success) return parsed.data;
      if (outcome.status === "conflict")
        throw new HuhuError("VERSION_CONFLICT", outcome.reason, {
          details: { deletionId: result.operationId, path: outcome.path },
        });
      throw errors.notFound("任务已经移除");
    });
  }

  list(owner: string): Result[] {
    const versions = this.versions();
    return this.journal
      .list()
      .filter(({ record }) => record.owner === ownerKey(owner))
      .map(({ record }) => this.result(record, versions));
  }

  resume(input: Resume, options: DeletionOptions, authorizeOrigin?: (kind: TaskDeleteRecord["kind"]) => void) {
    return this.run(async () => {
      const saved = this.journal.read(input.operationId);
      if (!saved || saved.record.owner !== ownerKey(options.owner)) throw errors.notFound("删除操作不存在");
      return this.advance(
        saved,
        {
          ...options,
          beforeCommit: () => {
            assertDeletionCurrent(options);
            authorizeOrigin?.(saved.record.kind);
          },
        },
        input.confirmations,
        input.verifiedRemovedIds,
      );
    });
  }

  private versions() {
    return { graphVersion: this.service.dependencies.snapshot().graphVersion, tree: this.service.folders.snapshot() };
  }

  private result(record: TaskDeleteRecord, versions = this.versions()): Result {
    const needsAttention = deletionNeedsAttention(record);
    const folderRemains = record.folderId !== null && versions.tree.byId.has(record.folderId);
    const complete =
      record.items.every(({ result }) => result?.status === "removed") &&
      (!record.folderId || record.foldersRemoved.length > 0);
    const folderConflictReason = folderRemains ? record.folderConflictReason : undefined;
    return {
      operationId: record.id,
      folderId: record.folderId,
      foldersRemoved: record.foldersRemoved,
      state: needsAttention ? "needs_attention" : complete ? "complete" : "partial",
      ...(record.recoveryProblem && { recoveryProblem: record.recoveryProblem }),
      ...(folderConflictReason && { folderConflictReason }),
      items: record.items.map(({ id, path, phase, result }) => ({
        id,
        result:
          result ??
          (phase === "attempting"
            ? { status: "uncertain", path, reason: "系统删除结果待核实" }
            : { status: "pending", path, reason: "尚未请求系统删除" }),
      })),
      graphVersion: versions.graphVersion,
      treeVersion: versions.tree.treeVersion,
    };
  }

  private async advance(
    saved: Stored,
    options: DeletionOptions,
    confirmations: Resume["confirmations"],
    verified: Resume["verifiedRemovedIds"] = [],
  ) {
    const { record } = saved;
    // A completed receipt is historical evidence, not authorization to edit later changes.
    const wasOpen =
      deletionNeedsAttention(record) ||
      record.items.some((item) => item.phase === "pending" || item.result?.status === "confirm-permanent");
    assertDeletionCurrent(options);
    const persist = async () => {
      saved.version = await this.journal.save(record, saved.version);
    };
    const tokens = new Map(confirmations?.map(({ id, confirmation }) => [id, confirmation]));
    if (
      tokens.size !== (confirmations?.length ?? 0) ||
      [...tokens.keys()].some((id) => !record.items.some((item) => item.id === id))
    )
      throw errors.invalidInput("删除确认的任务身份不符");
    if (!wasOpen) {
      if (verified.length) throw errors.invalidInput("只能核实确实已移除的待核实任务");
      const prefix = `${TASK_MUTATION_PREFIX}${record.id}`;
      const edges = this.d.repo.operations.load(prefix + "-edges");
      const folders = record.folderId ? this.d.repo.operations.load(prefix + "-folders") : null;
      // A terminal receipt is a readback. Only release a proof already durably
      // acknowledged by this receipt; never scan for new work or reopen its scope.
      if (record.cleaningIds?.length === 0 && edges?.state === "committed" && edges.retainCommitProof)
        this.d.repo.operations.releaseCommitProof(prefix + "-edges");
      if (record.foldersRemoved.length && folders?.state === "committed" && folders.retainCommitProof)
        this.d.repo.operations.releaseCommitProof(prefix + "-folders");
      // An unacknowledged committed folder proof can only be adopted as metadata.
      if (!record.foldersRemoved.length && folders?.state === "committed" && folders.retainCommitProof) {
        delete record.folderConflictReason;
        record.foldersRemoved = record.folderIds;
        await persist();
        this.d.repo.operations.releaseCommitProof(prefix + "-folders");
        for (const id of record.folderIds) this.d.publish("entity.changed", { kind: "task-folder", id, op: "deleted" });
      }
      return this.result(record);
    }
    const pending = async (error: unknown) => {
      options.signal?.throwIfAborted();
      if (
        !isHuhuError(error) ||
        !["WRITE_PARTIAL", "VERSION_CONFLICT", "NAME_CONFLICT", "INVALID_INPUT", "NOT_FOUND"].includes(error.code)
      )
        throw error;
      record.recoveryProblem = error.message;
      await persist();
      return this.result(record);
    };
    try {
      await this.steps.cleanupEdges(record, persist, options, true);
    } catch (error) {
      return pending(error);
    }
    for (const id of new Set(verified)) {
      const item = record.items.find((x) => x.id === id);
      if (
        !item ||
        (item.phase !== "attempting" && item.result?.status !== "uncertain") ||
        this.steps.taskPresent(item)
      ) {
        throw errors.invalidInput("只能核实确实已移除的待核实任务", { taskId: id });
      }
      item.result = { status: "removed", path: item.path, disposition: "verified" };
      item.phase = "resolved";
    }
    if (verified.length) await persist();
    for (const item of record.items) {
      if (item.result?.status === "removed" || item.result?.status === "conflict") continue;
      if (
        (item.phase === "attempting" || item.result?.status === "uncertain") &&
        (item.cleaned || !this.steps.retryable(item))
      ) {
        item.result = { status: "uncertain", path: item.path, reason: "系统删除结果待核实" };
        continue;
      }
      assertDeletionCurrent(options);
      await this.steps.attempt(record, item, persist, options, tokens.get(item.id));
    }
    await persist();
    try {
      await this.cleanup(record, persist, options, wasOpen);
      if (record.recoveryProblem) {
        delete record.recoveryProblem;
        await persist();
        for (const id of record.relatedIds) this.d.publish("entity.changed", { kind: "task", id, op: "updated" });
      }
    } catch (error) {
      return pending(error);
    }
    return this.result(record);
  }

  private async cleanup(
    record: TaskDeleteRecord,
    persist: () => Promise<void>,
    options: DeletionOptions,
    wasOpen: boolean,
  ) {
    // Known outcomes and consumed proofs are already durable. Stop new work
    // on cancel without changing the original authorization recheck cadence.
    options.signal?.throwIfAborted();
    const treeId = `${TASK_MUTATION_PREFIX}${record.id}-folders`;
    const folderCommitted =
      record.folderId !== null &&
      (record.foldersRemoved.length > 0 || this.d.repo.operations.load(treeId)?.state === "committed");
    const recheckSettled = wasOpen && !folderCommitted;
    if (recheckSettled && record.items.some((item) => item.cleaned && item.result?.status === "removed")) {
      this.steps.recoverStep(`${TASK_MUTATION_PREFIX}${record.id}-edges`);
      if (this.steps.reconcileSettledEdges(record, this.steps.inspectTasks())) await persist();
    }
    await this.steps.cleanupEdges(record, persist, options, false, recheckSettled);
    if (!record.folderId) return;
    if (record.foldersRemoved.length) {
      if (this.d.repo.operations.load(treeId)?.retainCommitProof) this.d.repo.operations.releaseCommitProof(treeId);
      return;
    }
    if (record.items.some(({ result, cleaned }) => result?.status !== "removed" || !cleaned)) return;
    const prior = this.d.repo.operations.load(treeId);
    if (prior?.state !== "committed") {
      assertDeletionCurrent(options);
      this.steps.recoverStep(treeId);
      const tree = this.service.folders.snapshot();
      if (!tree.byId.has(record.folderId))
        throw new HuhuError("WRITE_PARTIAL", "分类已不在原位置，缺少原分类删除提交证明");
      const conflict = async (message: string) => {
        record.folderConflictReason = message;
        await persist();
      };
      if (tree.treeVersion !== record.treeVersion)
        return conflict("分类结构已变化。分类未移除，请重新预览后确认删除。");
      const verifyRemoved = () => {
        const graph = this.service.dependencies.snapshotForWrite();
        // 冲突文件不会进入 entities。必须同时核对原路径、声明的 ID 和文件诊断。
        if (this.steps.reconcileSettledEdges(record, graph))
          throw new HuhuError("WRITE_PARTIAL", "分类内已移除的任务或依赖重现，请先核实原删除记录");
        return graph;
      };
      const plan = this.preview(record.folderId, tree, verifyRemoved(), options.signal);
      if (plan.taskCount > 0) return conflict("分类中出现新的任务。分类未移除，请重新预览后确认删除。");
      const removedIds = new Set(record.folderIds);
      const step = this.service.folders.prepareWrite(
        tree,
        tree.ordered.filter(({ id }) => !removedIds.has(id)),
      );
      const assertEmpty = () => {
        assertDeletionCurrent(options);
        const current = this.preview(record.folderId!, undefined, verifyRemoved(), options.signal);
        if (current.treeVersion !== tree.treeVersion || current.taskCount > 0)
          throw errors.versionConflict(current.graphVersion);
      };
      try {
        await this.d.repo.operations.run(treeId, "tasks-delete-folders", [step], {
          retainCommitProof: true,
          beforeCommit: assertEmpty,
          beforePublish: assertEmpty,
          beforeFinalize: () => {
            options.signal?.throwIfAborted();
            const live = verifyRemoved();
            this.steps.assertFolderDeclarations(removedIds, live);
            if (live.entities.some((e) => removedIds.has(live.board.index.byId.get(e.id)?.folderId ?? "")))
              throw errors.versionConflict(live.graphVersion);
          },
        });
      } catch (error) {
        options.signal?.throwIfAborted();
        if (!isHuhuError(error) || !["VERSION_CONFLICT", "NOT_FOUND"].includes(error.code)) throw error;
        return conflict("删除前分类或任务有变化。分类未移除，请重新预览后确认删除。");
      }
    }
    delete record.folderConflictReason;
    record.foldersRemoved = record.folderIds;
    await persist();
    this.d.repo.operations.releaseCommitProof(treeId);
    for (const id of record.folderIds) this.d.publish("entity.changed", { kind: "task-folder", id, op: "deleted" });
  }
}

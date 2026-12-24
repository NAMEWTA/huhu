import { createHash, randomUUID } from "node:crypto";
import { lstatSync } from "node:fs";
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
import {
  versionOf,
  inspectSystemDeletion,
  parseFrontmatter,
  type DeletionOptions,
  type Entity,
  type OpRecord,
  type OpStep,
} from "@huhu/vault";
import type { z } from "zod";
import { taskStamp } from "./task-batch.js";
import {
  TASK_MUTATION_PREFIX,
  deletionNeedsAttention,
  type TaskDeleteItem,
  type TaskDeleteRecord,
  type TaskRecovery,
} from "./task-recovery.js";
import type { TasksDeps, TasksService } from "./service.js";
import { problemReferencesTask, type DependencySnapshot } from "./task-dependencies.js";

type Resume = z.infer<typeof TaskDeletionResumeInput>;
type FolderDelete = z.infer<typeof TaskFolderDeleteInput>;
type BatchDelete = z.infer<typeof TaskBatchDeleteInput>;
type Result = z.infer<typeof TaskDeletionResult>;
type Stored = { record: TaskDeleteRecord; version: string };
const ownerKey = (owner: string) => createHash("sha256").update(owner).digest("hex");
export const retiredTemplatePath = (id: string) => `.huhu/tasks/retired-templates/${id}.json`;
const expectedVersion = (item: TaskDeleteItem) => item.cleanupVersion ?? item.expectedVersion;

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
  constructor(
    private readonly service: TasksService,
    private readonly d: TasksDeps,
    private readonly journal: TaskRecovery,
  ) {}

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
    this.previewEvidence(() => this.assertFolderDeclarations(folders, graph), signal);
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

  private readEvidence<T>(read: () => T, message: string, signal?: AbortSignal): T {
    signal?.throwIfAborted();
    try {
      const value = read();
      signal?.throwIfAborted();
      return value;
    } catch (error) {
      signal?.throwIfAborted();
      if (isHuhuError(error)) throw new HuhuError(error.code, message, { retryable: error.retryable });
      throw new HuhuError("WRITE_PARTIAL", message);
    }
  }

  private previewEvidence<T>(read: () => T, signal?: AbortSignal): T {
    return this.readEvidence(read, "无法核实分类删除范围，请检查任务文件后重新预览", signal);
  }

  private assertCurrent(options: DeletionOptions): void {
    options.signal?.throwIfAborted();
    options.beforeCommit?.();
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
    this.assertCurrent(options);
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
    this.rememberDependents(record, items, graph);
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
            this.assertCurrent(options);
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
    this.assertCurrent(options);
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
      await this.cleanupEdges(record, persist, options, true);
    } catch (error) {
      return pending(error);
    }
    for (const id of new Set(verified)) {
      const item = record.items.find((x) => x.id === id);
      if (!item || (item.phase !== "attempting" && item.result?.status !== "uncertain") || this.taskPresent(item)) {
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
        (item.cleaned || !this.retryable(item))
      ) {
        item.result = { status: "uncertain", path: item.path, reason: "系统删除结果待核实" };
        continue;
      }
      this.assertCurrent(options);
      await this.attempt(record, item, persist, options, tokens.get(item.id));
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

  private inspectTasks() {
    return this.d.repo.snapshotKind("task", "verify");
  }

  private uniqueTask(id: string, snapshot = this.inspectTasks()) {
    if (!snapshot.problems.some((p) => problemReferencesTask(p, id)))
      return snapshot.entities.find((entity) => entity.id === id);
  }

  private taskPresent(item: TaskDeleteItem, snapshot?: ReturnType<TaskDeletion["inspectTasks"]>) {
    try {
      if (lstatSync(this.d.files.abs(item.path), { throwIfNoEntry: false })) return true;
      const { entities, problems } = snapshot ?? this.inspectTasks();
      return entities.some((e) => e.id === item.id) || problems.some((p) => problemReferencesTask(p, item.id));
    } catch {
      // 目录或读集核对失败不能证明条目已消失。
      return true;
    }
  }

  private confirmAbsent(item: TaskDeleteItem, snapshot: ReturnType<TaskDeletion["inspectTasks"]>) {
    if (!this.taskPresent(item, snapshot)) return true;
    // The original removal already finished. A returning entry is never a retry target.
    item.phase = "resolved";
    item.result = { status: "uncertain", path: item.path, reason: "移除后任务重现或无法核实，请核对任务文件" };
    return false;
  }

  private retryable(item: TaskDeleteItem) {
    if (item.phase === "resolved" || !this.sameEntry(item)) return false;
    try {
      const live = this.uniqueTask(item.id);
      return live?.path === item.path && live.version === expectedVersion(item) && !live.readOnly;
    } catch {
      return false;
    }
  }

  private sameEntry(item: TaskDeleteItem): boolean {
    try {
      return item.revision === inspectSystemDeletion(this.d.files.root, item.path).revision;
    } catch {
      return false;
    }
  }

  private selectedVersionConflict(record: TaskDeleteRecord, entity: Entity): boolean {
    const selected = record.items.find(({ id }) => id === entity.id);
    return !!selected && (selected.result?.status === "conflict" || entity.version !== expectedVersion(selected));
  }

  private dependentConflict(record: TaskDeleteRecord, entity: Entity): string | undefined {
    if (entity.readOnly) return `后续任务 ${entity.id} 只读，无法清理依赖`;
    if (this.selectedVersionConflict(record, entity))
      return `后续任务 ${entity.id} 在删除预览后已变更，保留其依赖`;
  }

  // A duplicate drops both documents from entities. Keep the original downstream
  // paths even when the corresponding graph edge is no longer visible.
  private rememberDependents(
    record: TaskDeleteRecord,
    items: TaskDeleteItem[],
    snapshot: ReturnType<TaskDeletion["inspectTasks"]>,
  ) {
    const targets = new Map(items.map((item) => [item.id, item]));
    const related = new Set(record.relatedIds);
    let added = false;
    for (const { id, path, data } of snapshot.entities) {
      const before = data["prerequisiteIds"];
      if (!Array.isArray(before)) continue;
      for (const key of before) {
        const target = targets.get(key);
        if (!target || target.dependents.some((d) => d.id === id)) continue;
        target.dependents.push({ id, path });
        related.add(id);
        added = true;
      }
    }
    if (added) record.relatedIds = [...related];
    return added;
  }

  private verifyDependents(
    record: TaskDeleteRecord,
    items: TaskDeleteItem[],
    snapshot: ReturnType<TaskDeletion["inspectTasks"]>,
    versions?: Map<string, string>,
  ) {
    const known = new Map<string, Entity>();
    const selectedIds = new Map(record.items.map((item) => [item.id, item]));
    const selectedPaths = new Map(record.items.map((item) => [item.path, item]));
    const absent = new Set<string>();
    for (const item of items)
      for (const { id, path } of item.dependents) {
        const selected = selectedIds.get(id);
        if (selected !== selectedPaths.get(path))
          throw new HuhuError("WRITE_PARTIAL", `所选后续任务 ${id} 的原身份与路径不符`);
        if (selected) {
          if (absent.has(id)) continue;
          if (selected.result?.status === "removed" && !this.taskPresent(selected, snapshot)) {
            absent.add(id);
            continue;
          }
          const outcome = selected.result?.status;
          if (selected.phase === "attempting" || outcome === "removed" || outcome === "uncertain")
            throw new HuhuError("WRITE_PARTIAL", `所选后续任务 ${id} 待核实，保留原文件`);
        }
        const entity = known.get(id) ?? this.uniqueTask(id, snapshot);
        if (!entity || entity.path !== path || (versions?.has(path) && versions.get(path) !== entity.version))
          throw new HuhuError("WRITE_PARTIAL", `后续任务 ${id} 身份、位置或版本无法核实，请核对原文件`);
        known.set(id, entity);
      }
    this.assertDiagnosticEdges(record, new Set(items.map((item) => item.id)), snapshot);
    return [...known.values()];
  }

  // The semantic read model omits duplicate and schema-invalid declarations.
  // Read identified files only as evidence; they are never mutation targets.
  private *diagnosticDeclarations(snapshot: ReturnType<TaskDeletion["inspectTasks"]>) {
    for (const problem of snapshot.problems) {
      if ((problem.code !== "ID_CONFLICT" && problem.code !== "INVALID_SCHEMA") || !problem.entityId) continue;
      const data = this.readEvidence(() => {
        const file = this.d.files.read(problem.path);
        if (!file) throw errors.versionConflict("");
        const parsed = parseFrontmatter(file.bytes.toString("utf8"));
        const header = parsed.data["huhu"] as { id?: string; kind?: string } | undefined;
        if (parsed.errors.length || header?.id !== problem.entityId || header?.kind !== "task")
          throw errors.versionConflict("");
        return parsed.data;
      }, "无法核实任务文件，请检查后重试");
      yield { id: problem.entityId, data };
    }
  }

  private assertDiagnosticEdges(
    record: TaskDeleteRecord,
    ids: ReadonlySet<string>,
    snapshot: ReturnType<TaskDeletion["inspectTasks"]>,
  ) {
    if (!ids.size) return;
    for (const { id, data } of this.diagnosticDeclarations(snapshot)) {
      const before = data["prerequisiteIds"];
      if (Array.isArray(before) && before.some((key: unknown) => typeof key === "string" && ids.has(key))) {
        if (!record.relatedIds.includes(id)) record.relatedIds.push(id);
        throw new HuhuError("WRITE_PARTIAL", "后续任务文件无法唯一核实，请核对原文件");
      }
    }
  }

  private assertFolderDeclarations(folders: ReadonlySet<string>, snapshot: ReturnType<TaskDeletion["inspectTasks"]>) {
    for (const { data } of this.diagnosticDeclarations(snapshot)) {
      const folder = data["folderId"];
      if (typeof folder === "string" && folders.has(folder))
        throw new HuhuError("WRITE_PARTIAL", "分类内存在无法核实的任务文件，保留原分类");
    }
  }

  private assertFolderScope(record: TaskDeleteRecord, task: Entity) {
    if (!record.folderId) return;
    const tree = this.service.folders.snapshot();
    const folderId = task.data["folderId"];
    if (
      typeof folderId !== "string" ||
      !record.folderIds.includes(folderId) ||
      !tree.byId.has(record.folderId) ||
      !tree.includes(record.folderId, folderId, true)
    ) {
      throw new HuhuError("VERSION_CONFLICT", "任务已移出原分类删除范围，请重新预览并确认");
    }
  }

  private async attempt(
    record: TaskDeleteRecord,
    item: TaskDeleteItem,
    persist: () => Promise<void>,
    options: DeletionOptions,
    token: DeletionOptions["confirmation"],
  ): Promise<void> {
    const check = (publishing = false) => {
      const snapshot = this.inspectTasks();
      const current = this.uniqueTask(item.id, snapshot);
      if (!current || current.readOnly || current.version !== expectedVersion(item) || current.path !== item.path)
        throw new HuhuError("VERSION_CONFLICT", "任务已变更、移位、只读或无法读取，请重新预览并确认");
      this.assertFolderScope(record, current);
      if (record.folderId) this.assertFolderDeclarations(new Set(record.folderIds), snapshot);
      if (this.rememberDependents(record, [item], snapshot) && publishing) throw errors.versionConflict("");
      for (const entity of this.verifyDependents(record, [item], snapshot)) {
        const before = entity.data["prerequisiteIds"];
        if (!Array.isArray(before) || !before.includes(item.id)) continue;
        const conflict = this.dependentConflict(record, entity);
        if (conflict) throw errors.invalidInput(conflict);
      }
    };
    try {
      check();
      item.revision = inspectSystemDeletion(this.d.files.root, item.path).revision;
      if (
        item.confirmationNeedsRefresh &&
        item.result?.status === "confirm-permanent" &&
        token?.revision === item.result.revision
      )
        token = undefined;
    } catch (error) {
      options.signal?.throwIfAborted();
      item.phase = "resolved";
      item.result = {
        status: "conflict",
        path: item.path,
        reason: error instanceof Error ? error.message : "无法核对系统删除条目",
      };
      await persist();
      return;
    }
    item.phase = "attempting";
    delete item.result;
    delete item.confirmationNeedsRefresh;
    await persist();
    this.d.publish("entity.changed", { kind: "task", id: item.id, op: "updated" });
    try {
      const result = await this.d.deletion.remove(item.path, {
        ...options,
        expectedVersion: expectedVersion(item),
        confirmation: token,
        beforeCommit: () => {
          this.assertCurrent(options);
          if (!this.sameEntry(item)) throw errors.versionConflict(this.d.files.currentVersion(item.path) ?? "");
          check(true);
        },
      });
      item.result =
        result.status === "removed" && this.taskPresent(item)
          ? { status: "uncertain", path: item.path, reason: "系统回执与当前任务条目不一致" }
          : result;
      item.phase = item.result.status === "uncertain" && result.status !== "removed" ? "attempting" : "resolved";
    } catch (error) {
      // The durable attempting record permits explicit recovery if cancellation
      // interrupts a request after its intent has been recorded.
      options.signal?.throwIfAborted();
      const unchanged = this.sameEntry(item);
      if (!unchanged && (!isHuhuError(error) || error.code !== "VERSION_CONFLICT" || !this.uniqueTask(item.id))) {
        item.result = { status: "uncertain", path: item.path, reason: "系统删除结果待核实" };
      } else if (token && unchanged && isHuhuError(error) && error.code === "INVALID_INPUT") {
        item.phase = "pending";
        delete item.result;
        await persist();
        return this.attempt(record, item, persist, options, undefined);
      } else {
        item.phase = "resolved";
        item.result = {
          status: "conflict",
          path: item.path,
          reason: error instanceof Error ? error.message : "系统删除失败",
        };
      }
    }
    await persist();
    this.d.publish("entity.changed", { kind: "task", id: item.id, op: "updated" });
  }

  private recoverStep(id: string) {
    const op = this.d.repo.operations.load(id);
    if (op?.state !== "prepared" && op?.state !== "needs_attention") return;
    if (this.d.repo.operations.rollback(op).state === "needs_attention") {
      throw new HuhuError("WRITE_PARTIAL", "删除的跨边清理仍需核实", { details: { opId: id } });
    }
  }

  private async cleanupEdges(
    record: TaskDeleteRecord,
    persist: () => Promise<void>,
    options: DeletionOptions,
    committedOnly = false,
    recheckSettled = false,
  ) {
    const editId = `${TASK_MUTATION_PREFIX}${record.id}-edges`;
    const removed = record.items.filter(({ result, cleaned }) => result?.status === "removed" && !cleaned);
    const previous = this.d.repo.operations.load(editId);
    // [] is a durable acknowledgement. A crash before proof release must not
    // apply its scope to a later residual patch.
    const consumed = record.cleaningIds?.length === 0;
    if ((!removed.length || consumed) && previous?.retainCommitProof) this.d.repo.operations.releaseCommitProof(editId);
    if (!removed.length) return;
    let proof: OpRecord | null =
      !consumed && previous?.state === "committed" && previous.retainCommitProof ? previous : null;
    if (committedOnly && !proof) return;
    if (proof) {
      const scope = new Set(record.cleaningIds);
      if (scope.size !== removed.length || removed.some((item) => !scope.has(item.id)))
        throw new HuhuError("WRITE_PARTIAL", "清边证明与原确认范围不符，请核对删除记录");
    } else this.recoverStep(editId);
    this.assertCurrent(options);
    // 按同一份读集判定缺失和生成清边步骤。冲突项留在原核实记录中。
    const graph = this.service.dependencies.snapshotForWrite();
    let confirmed = removed.filter((item) => this.confirmAbsent(item, graph));
    if (!proof) {
      const ids = new Set(confirmed.map(({ id }) => id));
      this.rememberDependents(record, confirmed, graph);
      const targets = this.verifyDependents(record, confirmed, graph);
      const affected = targets.flatMap((entity) => {
        const before = entity.data["prerequisiteIds"];
        if (!Array.isArray(before)) return [];
        const prerequisiteIds = before.filter((id) => !ids.has(id));
        // A selected task that changed may prove a residual edge exists, but
        // its new version must not become the authority for an edge patch.
        if (this.selectedVersionConflict(record, entity)) return [];
        return before.length !== prerequisiteIds.length ? [{ entity, prerequisiteIds }] : [];
      });
      const updatedAt = taskStamp(this.d.now());
      const steps: OpStep[] = affected.map(({ entity, prerequisiteIds }) => {
        const conflict = this.dependentConflict(record, entity);
        if (conflict) throw errors.invalidInput(conflict);
        return this.d.repo.preparePatch(entity, { prerequisiteIds, updatedAt }).step;
      });
      for (const item of confirmed) {
        const path = retiredTemplatePath(item.id);
        if (!item.reconcilingEdges && item.retireTemplate && !this.d.files.exists(path))
          steps.push({
            action: "write",
            path,
            entityId: item.id,
            bytes: Buffer.from(JSON.stringify({ id: item.id })),
            expectedVersion: null,
          });
      }
      if (steps.length) {
        // 在提交任何边或退休标记之前，先保存排除项和本次证明的精确范围。
        record.cleaningIds = [...ids];
        await persist();
        const versions = new Map(targets.map(({ path, version }) => [path, version]));
        const patches = steps.flatMap((step, index) =>
          step.action === "write" && step.expectedVersion != null
            ? [{ index, path: step.path, before: step.expectedVersion, after: versionOf(step.bytes) }]
            : [],
        );
        const verify = (live: ReturnType<TaskDeletion["inspectTasks"]>, index: number) => {
          if (confirmed.filter((item) => this.confirmAbsent(item, live)).length !== confirmed.length)
            throw errors.versionConflict("");
          if (this.rememberDependents(record, confirmed, live)) throw errors.versionConflict("");
          for (const patch of patches) versions.set(patch.path, patch.index < index ? patch.after : patch.before);
          this.verifyDependents(record, confirmed, live, versions);
        };
        const check = (index: number) => {
          this.assertCurrent(options);
          verify(this.inspectTasks(), index);
        };
        proof = await this.d.repo.operations.run(editId, "tasks-delete-edges", steps, {
          retainCommitProof: true,
          beforeCommit: () => {
            this.assertCurrent(options);
            const live = this.service.dependencies.snapshotForWrite();
            verify(live, 0);
            this.service.dependencies.assertSnapshotVersion(live, graph.graphVersion);
          },
          beforePublish: check,
          beforeFinalize: () => check(steps.length),
        });
      }
    }
    const updates = proof?.steps.filter(({ beforeVersion }) => beforeVersion !== null) ?? [];
    record.relatedIds = [
      ...new Set([...record.relatedIds, ...updates.flatMap(({ entityId }) => (entityId ? [entityId] : []))]),
    ];
    for (const step of updates) {
      const item = record.items.find(({ id, path }) => id === step.entityId && path === step.path);
      // Only a committed patch from this operation can advance a selected task's version.
      if (item && step.beforeVersion === expectedVersion(item) && step.afterVersion !== null) {
        item.cleanupVersion = step.afterVersion;
        if (item.result?.status === "confirm-permanent") item.confirmationNeedsRefresh = true;
      }
    }
    // A proof covers the published versions, not a later duplicate or edit.
    // Keep the original removal pending until its raw prerequisites are gone.
    const live = this.inspectTasks();
    confirmed = confirmed.filter((item) => this.confirmAbsent(item, live));
    this.rememberDependents(record, confirmed, live);
    const newlyRemoved = confirmed.filter((item) => !item.reconcilingEdges);
    let residual = false;
    let laterChange = false;
    let conflict: unknown;
    try {
      const targets = this.verifyDependents(record, confirmed, live);
      const ids = new Set(confirmed.map((item) => item.id));
      residual = targets.some(({ data }) => {
        const before = data["prerequisiteIds"];
        return Array.isArray(before) && before.some((id) => ids.has(id));
      });
      // Include residuals that arrived while this newer transaction was publishing.
      if (recheckSettled) laterChange = this.reconcileSettledEdges(record, live);
      if (!residual) {
        for (const item of confirmed) {
          item.cleaned = true;
          delete item.reconcilingEdges;
        }
      }
    } catch (error) {
      conflict = error;
    }
    if (proof) record.cleaningIds = [];
    else delete record.cleaningIds;
    await persist();
    if (proof) this.d.repo.operations.releaseCommitProof(editId);
    // Independently verified ordinary dependents may have been committed while
    // a conflicted selected task prevents the removal receipt from settling.
    if (updates.length) this.d.repo.onWritten?.(updates.map(({ path }) => path));
    for (const { entityId } of updates)
      if (entityId) this.d.publish("entity.changed", { kind: "task", id: entityId, op: "updated" });
    if (conflict) throw conflict;
    if (residual) {
      if (committedOnly) return;
      throw new HuhuError("WRITE_PARTIAL", "提交后后续任务仍含依赖，请按原操作核对");
    }
    this.d.repo.onWritten?.(confirmed.map(({ path }) => path));
    for (const { id } of newlyRemoved) this.d.publish("entity.changed", { kind: "task", id, op: "deleted" });
    if (laterChange) throw new HuhuError("WRITE_PARTIAL", "已核实的依赖又有变化，请按原删除记录继续核实");
  }

  private reconcileSettledEdges(record: TaskDeleteRecord, snapshot: ReturnType<TaskDeletion["inspectTasks"]>) {
    const settled = record.items.filter((item) => item.cleaned && item.result?.status === "removed");
    if (!settled.length) return false;
    const absent = settled.filter((item) => this.confirmAbsent(item, snapshot));
    const ids = new Set(absent.map((item) => item.id));
    this.assertDiagnosticEdges(record, ids, snapshot);
    const residual = new Set<string>();
    for (const { data } of snapshot.entities) {
      const before = data["prerequisiteIds"];
      if (!Array.isArray(before)) continue;
      for (const id of before) if (typeof id === "string" && ids.has(id)) residual.add(id);
    }
    for (const item of absent) {
      if (!residual.has(item.id)) continue;
      // Persist the exact renewed obligation before touching any dependent.
      item.cleaned = false;
      item.reconcilingEdges = true;
    }
    return residual.size > 0 || absent.length !== settled.length;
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
      this.recoverStep(`${TASK_MUTATION_PREFIX}${record.id}-edges`);
      if (this.reconcileSettledEdges(record, this.inspectTasks())) await persist();
    }
    await this.cleanupEdges(record, persist, options, false, recheckSettled);
    if (!record.folderId) return;
    if (record.foldersRemoved.length) {
      if (this.d.repo.operations.load(treeId)?.retainCommitProof) this.d.repo.operations.releaseCommitProof(treeId);
      return;
    }
    if (record.items.some(({ result, cleaned }) => result?.status !== "removed" || !cleaned)) return;
    const prior = this.d.repo.operations.load(treeId);
    if (prior?.state !== "committed") {
      this.assertCurrent(options);
      this.recoverStep(treeId);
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
        if (this.reconcileSettledEdges(record, graph))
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
        this.assertCurrent(options);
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
            this.assertFolderDeclarations(removedIds, live);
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

import { lstatSync } from "node:fs";
import { errors, HuhuError, isHuhuError } from "@huhu/contracts";
import {
  versionOf,
  inspectSystemDeletion,
  parseFrontmatter,
  type DeletionOptions,
  type Entity,
  type OpRecord,
  type OpStep,
} from "@huhu/vault";
import { taskStamp } from "./task-batch.js";
import { TASK_MUTATION_PREFIX, type TaskDeleteItem, type TaskDeleteRecord } from "./task-recovery.js";
import type { TasksDeps, TasksService } from "./service.js";
import { problemReferencesTask } from "./task-dependencies.js";

export const retiredTemplatePath = (id: string) => `.huhu/tasks/retired-templates/${id}.json`;
const expectedVersion = (item: TaskDeleteItem) => item.cleanupVersion ?? item.expectedVersion;

export function readDeletionEvidence<T>(read: () => T, message: string, signal?: AbortSignal): T {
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

export function assertDeletionCurrent(options: DeletionOptions): void {
  options.signal?.throwIfAborted();
  options.beforeCommit?.();
}

export class TaskDeletionSteps {
  constructor(
    private readonly service: TasksService,
    private readonly d: TasksDeps,
  ) {}

  inspectTasks() {
    return this.d.repo.snapshotKind("task", "verify");
  }

  private uniqueTask(id: string, snapshot = this.inspectTasks()) {
    if (!snapshot.problems.some((p) => problemReferencesTask(p, id)))
      return snapshot.entities.find((entity) => entity.id === id);
  }

  taskPresent(item: TaskDeleteItem, snapshot?: ReturnType<TaskDeletionSteps["inspectTasks"]>) {
    try {
      if (lstatSync(this.d.files.abs(item.path), { throwIfNoEntry: false })) return true;
      const { entities, problems } = snapshot ?? this.inspectTasks();
      return entities.some((e) => e.id === item.id) || problems.some((p) => problemReferencesTask(p, item.id));
    } catch {
      // 目录或读集核对失败不能证明条目已消失。
      return true;
    }
  }

  private confirmAbsent(item: TaskDeleteItem, snapshot: ReturnType<TaskDeletionSteps["inspectTasks"]>) {
    if (!this.taskPresent(item, snapshot)) return true;
    // The original removal already finished. A returning entry is never a retry target.
    item.phase = "resolved";
    item.result = { status: "uncertain", path: item.path, reason: "移除后任务重现或无法核实，请核对任务文件" };
    return false;
  }

  retryable(item: TaskDeleteItem) {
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
    if (this.selectedVersionConflict(record, entity)) return `后续任务 ${entity.id} 在删除预览后已变更，保留其依赖`;
  }

  // A duplicate drops both documents from entities. Keep the original downstream
  // paths even when the corresponding graph edge is no longer visible.
  rememberDependents(
    record: TaskDeleteRecord,
    items: TaskDeleteItem[],
    snapshot: ReturnType<TaskDeletionSteps["inspectTasks"]>,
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
    snapshot: ReturnType<TaskDeletionSteps["inspectTasks"]>,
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
  private *diagnosticDeclarations(snapshot: ReturnType<TaskDeletionSteps["inspectTasks"]>) {
    for (const problem of snapshot.problems) {
      if ((problem.code !== "ID_CONFLICT" && problem.code !== "INVALID_SCHEMA") || !problem.entityId) continue;
      const data = readDeletionEvidence(() => {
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
    snapshot: ReturnType<TaskDeletionSteps["inspectTasks"]>,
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

  assertFolderDeclarations(folders: ReadonlySet<string>, snapshot: ReturnType<TaskDeletionSteps["inspectTasks"]>) {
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

  async attempt(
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
          assertDeletionCurrent(options);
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

  recoverStep(id: string) {
    const op = this.d.repo.operations.load(id);
    if (op?.state !== "prepared" && op?.state !== "needs_attention") return;
    if (this.d.repo.operations.rollback(op).state === "needs_attention") {
      throw new HuhuError("WRITE_PARTIAL", "删除的跨边清理仍需核实", { details: { opId: id } });
    }
  }

  async cleanupEdges(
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
    assertDeletionCurrent(options);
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
        const verify = (live: ReturnType<TaskDeletionSteps["inspectTasks"]>, index: number) => {
          if (confirmed.filter((item) => this.confirmAbsent(item, live)).length !== confirmed.length)
            throw errors.versionConflict("");
          if (this.rememberDependents(record, confirmed, live)) throw errors.versionConflict("");
          for (const patch of patches) versions.set(patch.path, patch.index < index ? patch.after : patch.before);
          this.verifyDependents(record, confirmed, live, versions);
        };
        const check = (index: number) => {
          assertDeletionCurrent(options);
          verify(this.inspectTasks(), index);
        };
        proof = await this.d.repo.operations.run(editId, "tasks-delete-edges", steps, {
          retainCommitProof: true,
          beforeCommit: () => {
            assertDeletionCurrent(options);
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

  reconcileSettledEdges(record: TaskDeleteRecord, snapshot: ReturnType<TaskDeletionSteps["inspectTasks"]>) {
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
}

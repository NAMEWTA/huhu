import { readdirSync } from "node:fs";
import {
  parseFrontmatter,
  versionOf,
  type Entity,
  type OpRecord,
  type SemanticRepository,
  type VaultFiles,
} from "@huhu/vault";
import { z } from "zod";
import { HuhuError, isId, TaskDeletionOutcome, TaskFolderDeletePreviewResult } from "@huhu/contracts";
import { TASK_FOLDERS_PATH } from "./folders.js";

const directory = ".huhu/tasks/deletions";
const item = z.strictObject({
  ...TaskFolderDeletePreviewResult.shape.tasks.element.shape,
  retireTemplate: z.boolean(),
  dependents: z.array(z.strictObject({ id: z.string(), path: z.string() })),
  phase: z.enum(["pending", "attempting", "resolved"]),
  revision: z.string().optional(),
  cleanupVersion: z.string().optional(),
  confirmationNeedsRefresh: z.literal(true).optional(),
  cleaned: z.boolean(),
  reconcilingEdges: z.literal(true).optional(),
  result: TaskDeletionOutcome.optional(),
});
const Record = z.strictObject({
  id: z.uuid(),
  owner: z.string(),
  kind: z.enum(["single", "batch", "folder"]),
  folderId: z.string().nullable(),
  folderIds: z.array(z.string()),
  treeVersion: z.string().nullable(),
  foldersRemoved: z.array(z.string()),
  items: z.array(item),
  relatedIds: z.array(z.string()),
  cleaningIds: z.array(z.string()).optional(),
  recoveryProblem: z.string().optional(),
  folderConflictReason: z.string().optional(),
});
export type TaskDeleteRecord = z.infer<typeof Record>;
export type TaskDeleteItem = z.infer<typeof item>;

// Clearing the last edge and committing the folder tree are separate durable steps.
// A crash between them must leave both the resume action and the related task locks.
export function deletionNeedsAttention(record: TaskDeleteRecord): boolean {
  return (
    !!record.recoveryProblem ||
    record.items.some(
      ({ phase, cleaned, result }) =>
        phase === "attempting" || result?.status === "uncertain" || (result?.status === "removed" && !cleaned),
    ) ||
    (record.folderId !== null &&
      !record.foldersRemoved.length &&
      !record.folderConflictReason &&
      record.items.every(({ result, cleaned }) => result?.status === "removed" && cleaned))
  );
}

export const TASK_MUTATION_PREFIX = "tasks-mutation-";
export const TASK_RECOVERY_PROBLEM = "任务相关的写入或删除正在恢复，派发已暂停";
export const TASK_ORDER_RECOVERY_PROBLEM = "排序或移动待恢复，列表沿用原位置，派发已暂停";

export class TaskRecovery {
  constructor(
    private readonly files: VaultFiles,
    private readonly repo: SemanticRepository,
  ) {}

  private path(id: string): string {
    return `${directory}/${id}.json`;
  }

  read(id: string) {
    const file = this.files.read(this.path(id));
    if (!file) return null;
    const record = Record.parse(JSON.parse(file.bytes.toString("utf8")));
    if (record.id !== id) throw new Error("删除记录身份不符");
    return { record, version: file.version };
  }

  list() {
    let names: string[];
    try {
      names = readdirSync(this.files.abs(directory));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    return names.flatMap((name) => (name.endsWith(".json") ? (this.read(name.slice(0, -5)) ?? []) : []));
  }

  async save(record: TaskDeleteRecord, version: string | null): Promise<string> {
    const bytes = Buffer.from(JSON.stringify(record) + "\n");
    if (version === versionOf(bytes) && this.files.currentVersion(this.path(record.id)) === version) return version;
    const written = await this.files.write(this.path(record.id), bytes, { expectedVersion: version });
    return written.version;
  }

  /** A prepared or ambiguous operation is authoritative even after an Engine restart. */
  frozen() {
    const ids = new Set<string>();
    const orderOperations: OpRecord[] = [];
    const orderRecoveryIds = new Set<string>();
    try {
      for (const { record } of this.list()) {
        if (deletionNeedsAttention(record)) {
          for (const id of record.relatedIds) ids.add(id);
          for (const { id } of record.items) ids.add(id);
        }
      }
      for (const operation of this.repo.operations.list(TASK_MUTATION_PREFIX)) {
        if (operation.state === "committed" || operation.state === "rolled_back") continue;
        const order = operation.kind === "tasks-batch-reorder" || operation.kind === "tasks-batch-move";
        if (order) orderOperations.push(operation);
        for (const step of operation.steps) {
          if (step.path === TASK_FOLDERS_PATH) continue;
          if (typeof step.entityId !== "string" || !isId(step.entityId, "task"))
            return { ids, all: true, orderOperations, orderRecoveryIds };
          ids.add(step.entityId);
          if (order && operation.state === "needs_attention") orderRecoveryIds.add(step.entityId);
        }
      }
      return { ids, all: false, orderOperations, orderRecoveryIds };
    } catch {
      // A damaged receipt cannot establish which tasks are safe.
      return { ids, all: true, orderOperations, orderRecoveryIds };
    }
  }

  /** Apply only the old placement to list rows. The live entity and graph remain authoritative. */
  displayEntities(entities: Entity[], { orderOperations } = this.frozen()): Entity[] {
    if (!orderOperations.length) return entities;
    const byId = new Map(entities.map((entity) => [entity.id, entity]));
    for (const operation of orderOperations) {
      for (const step of operation.steps) {
        const entity = step.entityId && byId.get(step.entityId);
        if (!entity || !step.retained || entity.version === step.beforeVersion) continue;
        const original = this.repo.operations.retainedOriginal(step);
        if (!original)
          throw new HuhuError("WRITE_PARTIAL", "无法核对排序或移动前的位置，请查看待恢复操作", {
            details: { opId: operation.opId, taskId: entity.id },
          });
        const { data } = parseFrontmatter(original.toString("utf8"));
        byId.set(entity.id, {
          ...entity,
          data: { ...entity.data, folderId: data["folderId"] ?? null, order: data["order"] ?? 0 },
        });
      }
    }
    return [...byId.values()];
  }
}

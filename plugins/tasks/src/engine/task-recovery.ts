import { readdirSync } from "node:fs";
import { versionOf, type SemanticRepository, type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { isId, TaskDeletionOutcome, TaskFolderDeletePreviewResult } from "@huhu/contracts";
import { TASK_FOLDERS_PATH } from "./folders.js";

const directory = ".huhu/tasks/deletions";
const item = z.strictObject({
  ...TaskFolderDeletePreviewResult.shape.tasks.element.shape,
  retireTemplate: z.boolean(),
  phase: z.enum(["pending", "attempting", "resolved"]),
  revision: z.string().optional(),
  cleanupVersion: z.string().optional(),
  confirmationNeedsRefresh: z.literal(true).optional(),
  cleaned: z.boolean(),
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
  recoveryProblem: z.string().optional(),
  folderConflictReason: z.string().optional(),
});
export type TaskDeleteRecord = z.infer<typeof Record>;
export type TaskDeleteItem = z.infer<typeof item>;

export const TASK_MUTATION_PREFIX = "tasks-mutation-";
export const TASK_RECOVERY_PROBLEM = "任务相关的写入或删除正在恢复，派发已暂停";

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
  frozen(): { ids: Set<string>; all: boolean } {
    const ids = new Set<string>();
    try {
      for (const { record } of this.list()) {
        if (record.recoveryProblem || record.items.some(({ phase, result, cleaned }) => phase === "attempting" || result?.status === "uncertain" || (result?.status === "removed" && !cleaned))) {
          for (const id of record.relatedIds) ids.add(id);
          for (const { id } of record.items) ids.add(id);
        }
      }
      for (const operation of this.repo.operations.list(TASK_MUTATION_PREFIX)) {
        if (operation.state === "committed" || operation.state === "rolled_back") continue;
        for (const step of operation.steps) {
          if (step.path === TASK_FOLDERS_PATH) continue;
          if (typeof step.entityId !== "string" || !isId(step.entityId, "task")) return { ids, all: true };
          ids.add(step.entityId);
        }
      }
      return { ids, all: false };
    } catch {
      // A damaged receipt cannot establish which tasks are safe.
      return { ids, all: true };
    }
  }
}

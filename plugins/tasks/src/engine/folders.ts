import { randomUUID } from "node:crypto";
import {
  CreateTaskFolderSchema,
  errors,
  HuhuError,
  MoveTaskFolderSchema,
  TaskFolderSchema,
  UpdateTaskFolderSchema,
  type TaskFolder,
  type TaskFolderTree,
  type TaskFolderWriteResult,
} from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { isFolderIcon } from "../shared/folder-look.js";
import { compareTaskOrder } from "../shared/folders.js";
import { WriteQueue } from "../shared/write-queue.js";

export const TASK_FOLDERS_PATH = ".huhu/tasks/folder-tree.json";
const Store = z.strictObject({
  schema: z.literal(1),
  nextColorSlot: z.int().nonnegative(),
  folders: z.array(TaskFolderSchema),
});
type Create = z.infer<typeof CreateTaskFolderSchema>;
type Update = z.infer<typeof UpdateTaskFolderSchema>;
type Move = z.infer<typeof MoveTaskFolderSchema>;
type Placement = Create["placement"];

function checkedIcon(icon: string | null): string | null {
  if (icon !== null && !isFolderIcon(icon)) throw errors.invalidInput("未知的分类图标");
  return icon;
}

type FolderPath = { path: string[]; ancestors: string[] };

export class TaskFolderSnapshot {
  readonly byId = new Map<string, TaskFolder>();
  readonly paths = new Map<string, FolderPath>();
  readonly ordered: TaskFolder[] = [];

  constructor(
    readonly treeVersion: string | null,
    folders: TaskFolder[],
    readonly nextColorSlot: number,
  ) {
    const children = new Map<string | null, TaskFolder[]>();
    const names = new Map<string | null, Set<string>>();
    const slots = new Set<number>();
    for (const folder of folders) {
      checkedIcon(folder.icon);
      if (this.byId.has(folder.id)) throw new Error("重复的分类 ID");
      if (folder.colorSlot >= nextColorSlot || slots.has(folder.colorSlot)) throw new Error("分类色号重复或超出游标");
      slots.add(folder.colorSlot);
      this.byId.set(folder.id, folder);
      const peers = names.get(folder.parentId) ?? new Set<string>();
      if (peers.has(folder.name)) throw new Error("同级分类重名");
      peers.add(folder.name);
      names.set(folder.parentId, peers);
      const siblings = children.get(folder.parentId) ?? [];
      siblings.push(folder);
      children.set(folder.parentId, siblings);
    }
    for (const siblings of children.values()) siblings.sort(compareTaskOrder);
    const pending = [...(children.get(null) ?? [])].reverse();
    while (pending.length) {
      const folder = pending.pop()!;
      const parent = folder.parentId === null ? undefined : this.paths.get(folder.parentId);
      this.ordered.push(folder);
      this.paths.set(folder.id, {
        path: [...(parent?.path ?? []), folder.name],
        ancestors: folder.parentId === null ? [] : [...parent!.ancestors, folder.parentId],
      });
      const nested = children.get(folder.id) ?? [];
      for (let i = nested.length - 1; i >= 0; i--) pending.push(nested[i]!);
    }
    if (this.ordered.length !== folders.length) throw new Error("分类有环或缺少父级");
  }

  assertFolder(id: string | null): void {
    if (id !== null && !this.byId.has(id)) throw errors.invalidInput("所选分类不存在", { folderId: id });
  }

  includes(parent: string | null, folderId: string | null, includeDescendants: boolean): boolean {
    if (parent === folderId) return true;
    if (!includeDescendants) return false;
    if (parent === null) return true;
    return folderId !== null && (this.paths.get(folderId)?.ancestors.includes(parent) ?? false);
  }

  list(openTasks: Iterable<string | null>): TaskFolderTree {
    const counts = new Map<string | null, number>();
    let openCount = 0;
    for (const id of openTasks) {
      openCount++;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const totals = new Map(counts);
    for (let i = this.ordered.length - 1; i >= 0; i--) {
      const { id, parentId } = this.ordered[i]!;
      if (parentId !== null) totals.set(parentId, (totals.get(parentId) ?? 0) + (totals.get(id) ?? 0));
    }
    return {
      treeVersion: this.treeVersion,
      root: { id: null, openCount, directOpenCount: counts.get(null) ?? 0 },
      folders: this.ordered.map((folder) => ({
        ...folder,
        path: [...this.paths.get(folder.id)!.path],
        openCount: totals.get(folder.id) ?? 0,
        directOpenCount: counts.get(folder.id) ?? 0,
      })),
    };
  }
}

export class TaskFolders {
  private readonly writes = new WriteQueue();
  private cached: TaskFolderSnapshot | undefined;

  constructor(
    private readonly files: VaultFiles,
    private readonly now: () => Date,
    private readonly changed: (id: string, op: "created" | "updated") => void,
  ) {}

  snapshot(): TaskFolderSnapshot {
    const file = this.files.read(TASK_FOLDERS_PATH);
    const version = file?.version ?? null;
    if (this.cached?.treeVersion === version) return this.cached;
    try {
      const { folders, nextColorSlot } = file
        ? Store.parse(JSON.parse(file.bytes.toString("utf8")))
        : { folders: [], nextColorSlot: 0 };
      return (this.cached = new TaskFolderSnapshot(version, folders, nextColorSlot));
    } catch (error) {
      throw new HuhuError("WRITE_PARTIAL", "任务分类树无法读取", {
        details: { path: TASK_FOLDERS_PATH, reason: error instanceof Error ? error.message : String(error) },
      });
    }
  }

  withWrite<T>(write: () => Promise<T>): Promise<T> {
    return this.writes.run(TASK_FOLDERS_PATH, write);
  }

  drainWrites(): Promise<void> {
    return this.writes.drain();
  }

  prepareWrite(tree: TaskFolderSnapshot, folders: TaskFolder[], nextColorSlot = tree.nextColorSlot) {
    const parsed = Store.parse({ schema: 1, folders, nextColorSlot });
    new TaskFolderSnapshot(tree.treeVersion, parsed.folders, parsed.nextColorSlot);
    return {
      action: "write",
      path: TASK_FOLDERS_PATH,
      bytes: Buffer.from(JSON.stringify(parsed, null, 2) + "\n"),
      expectedVersion: tree.treeVersion,
    } as const;
  }

  create(input: Create, beforeCommit?: () => void): Promise<TaskFolderWriteResult> {
    input = CreateTaskFolderSchema.parse(input);
    return this.write(
      input.expectedTreeVersion,
      "created",
      (tree, at) => {
        const folder: TaskFolder = {
          id: `folder-${randomUUID()}`,
          parentId: input.parentId,
          name: input.name,
          colorSlot: tree.nextColorSlot,
          icon: checkedIcon(input.icon ?? null),
          order: 0,
          createdAt: at,
          updatedAt: at,
          version: randomUUID(),
        };
        return {
          ...this.place(tree, folder, input.placement ?? { beforeId: null }, at),
          nextColorSlot: tree.nextColorSlot + 1,
        };
      },
      beforeCommit,
    );
  }

  update(input: Update, beforeCommit?: () => void): Promise<TaskFolderWriteResult> {
    input = UpdateTaskFolderSchema.parse(input);
    return this.write(
      input.expectedTreeVersion,
      "updated",
      (tree, at) => {
        const current = this.current(tree, input);
        const patch = input.patch;
        const folder = {
          ...current,
          name: patch.name ?? current.name,
          icon: checkedIcon(patch.icon === undefined ? current.icon : patch.icon),
          version: randomUUID(),
          updatedAt: at,
        };
        return this.place(tree, folder, patch.placement, at);
      },
      beforeCommit,
    );
  }

  move(input: Move, beforeCommit?: () => void): Promise<TaskFolderWriteResult> {
    input = MoveTaskFolderSchema.parse(input);
    return this.write(
      input.expectedTreeVersion,
      "updated",
      (tree, at) => {
        const current = this.current(tree, input);
        if (tree.includes(current.id, input.parentId, true)) throw errors.invalidInput("不能把分类移入自身或其后代");
        const folder = { ...current, parentId: input.parentId, version: randomUUID(), updatedAt: at };
        return this.place(tree, folder, input.placement ?? { beforeId: null }, at);
      },
      beforeCommit,
    );
  }

  private current(tree: TaskFolderSnapshot, input: { id: string; expectedVersion: string }): TaskFolder {
    const current = tree.byId.get(input.id);
    if (!current) throw errors.notFound("分类不存在");
    if (current.version !== input.expectedVersion) throw errors.versionConflict(current.version);
    return current;
  }

  place(tree: TaskFolderSnapshot, folder: TaskFolder, placement: Placement, at: string) {
    tree.assertFolder(folder.parentId);
    const siblings = tree.ordered.filter(({ id, parentId }) => id !== folder.id && parentId === folder.parentId);
    if (siblings.some(({ name }) => name === folder.name)) throw errors.nameConflict(folder.name);
    const changed = new Map([[folder.id, folder]]);
    if (placement && "order" in placement) folder.order = placement.order;
    else if (placement) {
      const index =
        placement.beforeId === null ? siblings.length : siblings.findIndex(({ id }) => id === placement.beforeId);
      if (index < 0) throw errors.invalidInput("排序锚点必须是目标下的同级分类");
      const previous = siblings[index - 1]?.order ?? -1;
      const next = siblings[index]?.order;
      if (next === undefined && previous < Number.MAX_SAFE_INTEGER) folder.order = previous + 1;
      else if (next !== undefined && next - previous > 1) folder.order = Math.floor(previous / 2 + next / 2);
      else {
        // Adjacent integer keys can be compacted in the same atomic tree write.
        siblings.splice(index, 0, folder);
        siblings.forEach((entry, order) => {
          if (entry.id === folder.id) folder.order = order;
          else if (entry.order !== order)
            changed.set(entry.id, { ...entry, order, version: randomUUID(), updatedAt: at });
        });
      }
    }
    const folders = [...tree.ordered.filter(({ id }) => !changed.has(id)), ...changed.values()];
    return { folder, folders };
  }

  private write(
    expectedTreeVersion: string | null | undefined,
    op: "created" | "updated",
    edit: (
      tree: TaskFolderSnapshot,
      at: string,
    ) => { folder: TaskFolder; folders: TaskFolder[]; nextColorSlot?: number },
    beforeCommit?: () => void,
  ): Promise<TaskFolderWriteResult> {
    return this.withWrite(async () => {
      this.files.assertWritable();
      const tree = this.snapshot();
      if (expectedTreeVersion !== undefined && tree.treeVersion !== expectedTreeVersion)
        throw errors.versionConflict(tree.treeVersion ?? "");
      const { folder, folders, nextColorSlot } = edit(tree, this.now().toISOString());
      const { path, bytes, expectedVersion } = this.prepareWrite(tree, folders, nextColorSlot);
      const result = await this.files.write(path, bytes, { expectedVersion, ...(beforeCommit && { beforeCommit }) });
      this.changed(folder.id, op);
      return { folder, treeVersion: result.version };
    });
  }
}

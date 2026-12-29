import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { TaskWritableSchema } from "@huhu/contracts";
import { OperationLog, SemanticRepository, SystemDeletion, VaultFiles } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { TASK_FOLDERS_PATH } from "../src/engine/folders.js";
import { TasksService } from "../src/engine/service.js";
import { durableIO } from "../../../tests/fixtures/durable-vault.js";

test("复制分类时，每次发布任务文件后，其前置副本已经存在", durableIO, async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-folder-copy-"));
  try {
    mkdirSync(path.join(root, ".huhu"));
    const files = new VaultFiles(root);
    const operations = new OperationLog(files, path.join(root, ".huhu", "operations"));
    const repo = new SemanticRepository(files, operations);
    const tasks = new TasksService({
      files,
      repo,
      deletion: new SystemDeletion(files, async () => false),
      now: () => new Date("2026-11-10T12:00:00Z"),
      zone: () => "UTC",
      pathKind: () => null,
      publish: () => {},
    });
    const origin = { kind: "desktop" } as const;
    const { folder } = await tasks.folders.create({ name: "原分类", parentId: null });
    const create = (title: string, prerequisiteIds: string[] = []) =>
      tasks.create(TaskWritableSchema.parse({ title, folderId: folder.id, prerequisiteIds }), origin);
    const prerequisite = await create("Z prerequisite");
    const dependent = await create("A dependent", [prerequisite.id]);
    expect(repo.list("task").map(({ id }) => id)).toEqual([dependent.id, prerequisite.id]);

    const orphanedAtPublication: string[][] = [];
    const beforeCopy = files.read(TASK_FOLDERS_PATH)!;
    let failAfterTree = true;
    const run = operations.run.bind(operations);
    vi.spyOn(operations, "run").mockImplementation((id, kind, steps, hooks) =>
      run(id, kind, steps, {
        ...hooks,
        afterPublish(index, creationPeer) {
          hooks?.afterPublish?.(index, creationPeer);
          const current = repo.list("task");
          const present = new Set(current.map(({ id }) => id));
          orphanedAtPublication.push(
            current
              .filter(({ data }) => (data["prerequisiteIds"] as string[]).some((id) => !present.has(id)))
              .map(({ data }) => String(data["title"])),
          );
        },
        beforeFinalize(creationPeer) {
          hooks?.beforeFinalize?.(creationPeer);
          if (failAfterTree) throw new Error("分类树发布后回滚");
        },
      }),
    );

    const copyFolder = () => tasks.batch.copy({ folderId: folder.id }, origin, () => {});
    await expect(copyFolder()).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "rolled_back" } });
    expect(files.read(TASK_FOLDERS_PATH)).toEqual(beforeCopy);
    expect(repo.list("task").map(({ id }) => id)).toEqual([dependent.id, prerequisite.id]);
    expect(tasks.folders.snapshot().nextColorSlot).toBe(1);

    failAfterTree = false;
    orphanedAtPublication.length = 0;
    const copy = await copyFolder();
    expect(orphanedAtPublication).toEqual([[], [], []]);
    const copies = tasks.list({ folderId: copy.folderId });
    expect(copies.find(({ title }) => title === dependent.title)?.prerequisiteIds).toEqual([
      copies.find(({ title }) => title === prerequisite.title)?.id,
    ]);
    expect(tasks.folders.snapshot().byId.get(copy.folderId)?.colorSlot).toBe(1);

    const [concurrentCopy, created] = await Promise.all([
      copyFolder(),
      tasks.folders.create({ name: "同时创建", parentId: null }),
    ]);
    const tree = tasks.folders.snapshot();
    expect([tree.byId.get(concurrentCopy.folderId)?.colorSlot, created.folder.colorSlot].sort()).toEqual([2, 3]);
    expect(tree.nextColorSlot).toBe(4);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

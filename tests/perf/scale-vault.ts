import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { TaskWritableSchema } from "../../packages/contracts/src/dto/task.js";
import { OperationLog, SemanticRepository, SystemDeletion, VaultFiles } from "../../packages/vault/src/index.js";
import { TasksService } from "../../plugins/tasks/src/engine/service.js";

/**
 * quality.md §1 的 scale-vault 生成器：10,000 篇笔记（约 100 MiB）、1,000 个任务、1,000 个档案。
 * 笔记按 50 个文件夹分布，带标签与双链；任务经服务写入，档案是 .huhu/notes/archives/项目/<名称>/index.md（文件夹笔记），格式与真实使用一致。
 * 用法：`pnpm exec tsx tests/perf/scale-vault.ts <目录> [笔记数] [任务数] [档案数]`，或在测试里直接调用 createScaleVault。
 */
const WORDS = [
  "发布",
  "计划",
  "复盘",
  "架构",
  "接口",
  "性能",
  "索引",
  "笔记",
  "任务",
  "档案",
  "自动化",
  "版本",
  "同步",
  "终端",
  "保险箱",
  "插件",
  "网关",
  "编辑器",
  "批注",
  "回收站",
];

export interface ScaleOptions {
  notes?: number;
  tasks?: number;
  archives?: number;
  /** 每篇笔记的段落数；默认 220 段 ≈ 10 KiB，10,000 篇约 100 MiB。 */
  paragraphs?: number;
}

async function withTaskSeeder(root: string, seed: (tasks: TasksService) => Promise<void>): Promise<void> {
  using scratch = mkdtempDisposableSync(path.join(tmpdir(), "huhu-scale-ops-"));
  const files = new VaultFiles(root);
  const repo = new SemanticRepository(files, new OperationLog(files, path.join(scratch.path, "ops")));
  await seed(
    new TasksService({
      repo,
      files,
      deletion: new SystemDeletion(files, async () => false),
      publish: () => undefined,
      zone: () => "UTC",
      now: () => new Date(),
      pathKind: () => null,
    }),
  );
}

/** Prepare the task scroll workload before the Engine starts watching the Vault. */
export async function seedTaskScrollVault(root: string, rows: number): Promise<void> {
  await withTaskSeeder(root, async (tasks) => {
    const templateTitle = "模板任务";
    const template = await tasks.create(TaskWritableSchema.parse({ title: templateTitle, type: "human" }), {
      kind: "desktop",
    });
    const contents = readFileSync(path.join(root, template.path), "utf8");
    const directory = path.dirname(path.join(root, template.path));
    for (let index = 0; index < rows - 1; index++) {
      const id = `${template.id}${String(index).padStart(4, "0")}`;
      const title = `任务 ${index}`;
      writeFileSync(
        path.join(directory, `${title}--${id}.md`),
        contents.replaceAll(template.id, id).replace(templateTitle, title),
      );
    }
  });
}

/** A real 1,000-task fan-out in an isolated fixture, with a wrapped middle
 * row. Reuse service-produced owner files and clone only within the disposable
 * fixture before Engine starts. This keeps the native trip independent of
 * repeated write/journal timings. */
export async function seedTaskRailVault(root: string): Promise<void> {
  await withTaskSeeder(root, async (tasks) => {
    const make = (index: number, order: number, prerequisiteIds: string[] = [], tags: string[] = []) =>
      tasks.create(
        TaskWritableSchema.parse({
          title: `轨道 ${String(index).padStart(4, "0")}`,
          type: "human",
          order,
          prerequisiteIds,
          tags,
        }),
        { kind: "desktop" },
      );
    const source = await make(0, 0);
    const early = await make(1, 1, [source.id]);
    await make(
      500,
      500,
      [source.id],
      Array.from({ length: 14 }, (_, i) => `原型折行标签${i + 1}需核对`),
    );
    const late = await make(501, 501, [source.id]);
    for (const [template, start, end] of [
      [early, 2, 500],
      [late, 502, 1000],
    ] as const) {
      const file = path.join(root, template.path);
      const contents = readFileSync(file, "utf8");
      for (let index = start; index < end; index++) {
        const suffix = String(index).padStart(4, "0");
        const id = `${template.id}${suffix}`;
        const title = `轨道 ${suffix}`;
        writeFileSync(
          path.join(path.dirname(file), `${title}--${id}.md`),
          contents.replaceAll(template.id, id).replace(template.title, title),
        );
      }
    }
  });
}

export async function createScaleVault(
  root: string,
  o: ScaleOptions = {},
): Promise<{ notes: number; tasks: number; archives: number }> {
  const notes = o.notes ?? 10_000;
  const tasks = o.tasks ?? 1_000;
  const archives = o.archives ?? 1_000;
  const paragraphs = o.paragraphs ?? 220;
  mkdirSync(root, { recursive: true });
  for (let i = 0; i < notes; i++) {
    const dir = path.join(root, `文件夹${i % 50}`);
    if (i < 50) mkdirSync(dir, { recursive: true });
    const body = Array.from(
      { length: paragraphs },
      (_, k) =>
        `${WORDS[(i + k) % WORDS.length]}${WORDS[(i * 7 + k) % WORDS.length]}相关的第 ${k} 段内容，链接 [[笔记${(i + 1) % notes}]]。`,
    ).join("\n");
    writeFileSync(path.join(dir, `笔记${i}.md`), `# 笔记${i}\n\n#${WORDS[i % WORDS.length]}\n\n${body}\n`);
  }
  // 任务经服务写入；操作日志放在 Vault 之外，不污染被测目录
  await withTaskSeeder(root, async (service) => {
    const folderIds: string[] = [];
    for (let index = 0; index < Math.min(20, tasks); index++) {
      const { folder } = await service.folders.create({ parentId: null, name: `分类${index}` });
      folderIds.push(folder.id);
    }
    for (let i = 0; i < tasks; i++) {
      const word = WORDS[i % WORDS.length];
      const input = TaskWritableSchema.parse({
        title: `任务 ${i} ${word}`,
        body: `任务正文 ${i}`,
        tags: [word],
        folderId: folderIds[i % folderIds.length],
      });
      await service.create(input, { kind: "desktop" });
    }
  });
  // 档案 = .huhu/notes/archives/<类型>/<名称>/ 下的文件夹笔记：类型的 index.md 是字段模板，档案的 index.md 存字段值
  mkdirSync(path.join(root, ".huhu/notes/archives/项目"), { recursive: true });
  writeFileSync(
    path.join(root, ".huhu/notes/archives/项目/index.md"),
    "---\nicon: folder\nfields:\n  - name: 负责人\n    type: text\n---\n",
  );
  for (let i = 0; i < archives; i++) {
    const dir = path.join(root, `.huhu/notes/archives/项目/档案 ${i}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "index.md"), `---\n负责人: "负责人${i % 30}"\n---\n档案正文 ${i}\n`);
  }
  return { notes, tasks, archives };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, n, t, a] = process.argv.slice(2);
  if (!dir) throw new Error("用法：tsx tests/perf/scale-vault.ts <目录> [笔记数] [任务数] [档案数]");
  const t0 = Date.now();
  createScaleVault(dir, {
    ...(n ? { notes: Number(n) } : {}),
    ...(t ? { tasks: Number(t) } : {}),
    ...(a ? { archives: Number(a) } : {}),
  }).then((r) => console.log(`scale-vault 已生成：${JSON.stringify(r)}，用时 ${Date.now() - t0} ms`));
}

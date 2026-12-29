import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { newId, TaskBatchReorderInput, TaskDtoSchema, type TaskOrigin, type TaskWritable } from "@huhu/contracts";
import { OperationLog, patchFrontmatter, SemanticRepository, SystemDeletion, VaultFiles } from "@huhu/vault";
import { afterEach, describe, expect, test, vi } from "vitest";
import { systemDeletionOptions } from "@huhu/kernel";
import { TASK_FOLDERS_PATH, TaskFolders } from "../src/engine/folders.js";
import { agentDispatchBlocker, TasksService, type TasksDeps } from "../src/engine/service.js";
import { taskSyncValidation } from "../src/engine/task-sync-validation.js";
import { durableIO } from "../../../tests/fixtures/durable-vault.js";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function setup(
  nowIso = "2026-11-10T12:00:00Z",
  {
    trash,
    watched = false,
    ...over
  }: { watched?: boolean; hasDispatchOccupancy?: () => boolean; trash?: (absolute: string) => Promise<boolean> } = {},
) {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-t-"));
  dirs.push(d);
  const root = path.join(d, "v");
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  const files = new VaultFiles(root);
  const events: [string, unknown][] = [];
  let now = new Date(nowIso);
  const repo = new SemanticRepository(files, new OperationLog(files, path.join(d, "ops")), undefined, watched);
  if (watched) {
    files.receipts.onRemoval((relative) => repo.invalidatePaths([relative]));
    repo.onWritten = (paths) => repo.invalidatePaths(paths);
  }
  const deps: TasksDeps = {
    repo,
    deletion: new SystemDeletion(files, async ({ path: relative }) => {
      if (trash) return trash(files.abs(relative));
      renameSync(files.abs(relative), path.join(d, "os-trash.md"));
      return true;
    }),
    files,
    publish: (t, p) => events.push([t, p]),
    zone: () => "UTC",
    now: () => now,
    pathKind: (rel) =>
      rel.includes("..") ? null : existsSync(path.join(root, rel)) ? (rel.endsWith(".md") ? "file" : "folder") : null,
    ...over,
  };
  return { svc: new TasksService(deps), deps, repo, root, events, setNow: (iso: string) => (now = new Date(iso)) };
}
const desktop: TaskOrigin = { kind: "desktop" };
const agentExec = { spaceId: "space-1", provider: "codex", model: null, effort: null, fast: false };
const w = (over: Partial<TaskWritable> = {}): TaskWritable => ({
  title: "A",
  type: "human",
  body: "",
  tags: [],
  due: null,
  folderId: null,
  prerequisiteIds: [],
  execution: null,
  ...over,
});

describe("TasksService（schema 3）", () => {
  test("列表与详情共享正文规则，外部编辑后仍按当前版本解析", async () => {
    const { svc, root } = setup();
    const task = await svc.create(w({ body: "第一行\n```md\n</task>\n```\n[[引用.md]]" }), desktop);
    await svc.addComment(task.id, {
      id: "human-comment",
      at: "2026-11-10T12:01:00Z",
      source: "human",
      body: "保留评论",
    });
    const file = path.join(root, task.path);
    const before = readFileSync(file, "utf8");
    expect(svc.list()).toEqual([svc.read(task.id)]);
    expect(svc.list()[0]).toMatchObject({
      comments: [{ id: "human-comment", body: "保留评论" }],
      problems: [],
      references: [{ path: "引用.md" }],
    });

    const edited = before.replace("第一行", "外部编辑").replace(/\n/g, "\r\n");
    writeFileSync(file, edited);
    expect(svc.list({ query: "外部编辑" })).toEqual([svc.read(task.id)]);
    expect(svc.read(task.id).version).not.toBe(task.version);

    const broken = edited.replace(/\r\n<\/task>\r\n(?=<comments>|\r\n<comments>)/, "\r\n");
    expect(broken).not.toBe(edited);
    writeFileSync(file, broken);
    const detail = svc.read(task.id);
    expect(detail.problems.length).toBeGreaterThan(0);
    expect(svc.list()).toEqual([detail]);
    expect(readFileSync(file, "utf8")).toBe(broken);
  });

  test("只改任务分类时保留自定义物理文件名及原双链", async () => {
    const { svc, root } = setup();
    const task = await svc.create(w({ title: "归档材料" }), desktop);
    const folder = (await svc.folders.create({ name: "工作", parentId: null })).folder;
    const customPath = ".huhu/tasks/items/用户起的文件名.md";
    renameSync(path.join(root, task.path), path.join(root, customPath));
    const link = await svc.create(w({ title: "引用原任务", body: `[[${customPath}]]` }), desktop);

    const changed = await svc.update(task.id, task.version, { folderId: folder.id, title: task.title });
    expect(changed).toMatchObject({ path: customPath, folderId: folder.id, inputRevision: task.inputRevision });
    expect(existsSync(path.join(root, task.path))).toBe(false);
    expect(svc.read(link.id).references).toMatchObject([{ path: customPath, exists: true }]);
  });

  test.each([
    { due: "2026-99-99" },
    { due: "2026-02-30" },
    { status: "completed", completedAt: "2026-99-99T12:00" },
    { status: "completed", completedAt: "2026-02-30T12:00:00Z" },
    { startAt: "2026-12-02T12:00:00+08:00" },
    { availableAt: "2026-12-02T25:00:00Z" },
  ])("无效日期或已移除的时间字段 %j 进入文件问题并保留原字节", async (patch) => {
    const { svc, root, repo } = setup();
    const task = await svc.create(w({ due: "2024-02-29" }), desktop);
    expect(TaskDtoSchema.parse(task).due).toBe("2024-02-29");
    expect(TaskDtoSchema.safeParse({ ...task, ...patch }).success).toBe(false);
    const file = path.join(root, task.path);
    const invalid = Buffer.from(patchFrontmatter(readFileSync(file, "utf8"), patch));
    writeFileSync(file, invalid);
    expect(svc.list()).toEqual([]);
    expect(repo.problemList()).toMatchObject([{ path: task.path, code: "INVALID_SCHEMA" }]);
    expect(readFileSync(file)).toEqual(invalid);
  });

  test("同步独立任务时也拒绝已移除的时间字段", async () => {
    const { svc, root } = setup();
    const task = await svc.create(w({ availableAt: "2099-01-01T00:00:00Z" }), desktop);
    const original = readFileSync(path.join(root, task.path), "utf8");
    const validate = (text: string) =>
      taskSyncValidation(root).validate([{ path: task.path, read: async () => Buffer.from(text) }]);
    expect(await validate(original)).toBeUndefined();
    expect(await validate(patchFrontmatter(original, { startAt: null }))).toMatchObject({
      paths: [task.path],
      reason: expect.stringContaining("已移除"),
    });
  });

  test("schema 3 拒绝已退役的 reminders，保留用户原文件", async () => {
    const { svc, root, repo } = setup();
    const task = await svc.create(w(), desktop);
    const file = path.join(root, task.path);
    const retired = Buffer.from(patchFrontmatter(readFileSync(file, "utf8"), { reminders: [] }));
    writeFileSync(file, retired);
    expect(svc.list()).toEqual([]);
    expect(repo.problemList()).toMatchObject([
      { path: task.path, code: "INVALID_SCHEMA", message: expect.stringContaining("reminders") },
    ]);
    expect(readFileSync(file)).toEqual(retired);
  });

  test("YAML timestamp 标签无法把无效截止日期归一成有效日期", async () => {
    const { svc, root, repo } = setup();
    const task = await svc.create(w(), desktop);
    const file = path.join(root, task.path);
    const invalid = readFileSync(file, "utf8").replace(/^due: null$/m, "due: !!timestamp 2026-02-30");
    writeFileSync(file, invalid);
    expect(svc.list()).toEqual([]);
    expect(repo.problemList()).toMatchObject([{ path: task.path, code: "INVALID_SCHEMA" }]);
    expect(readFileSync(file, "utf8")).toBe(invalid);
  });

  test("规则模板重交同一发生只创建一项任务并发布一次创建事件", async () => {
    const { svc, events } = setup();
    const template = {
      taskId: newId("task"),
      ruleId: "rule-1",
      occurrenceId: "occ-1",
      title: "规则待办",
      body: "正文",
      execution: null,
    };
    const [first, retry] = await Promise.all([svc.createFromRule(template), svc.createFromRule(template)]);
    expect(retry).toEqual(first);
    expect(first).toMatchObject({
      id: template.taskId,
      type: "human",
      status: "open",
      origin: { kind: "automation", ruleId: "rule-1", activationId: "occ-1" },
    });
    expect(svc.list()).toHaveLength(1);
    expect(events.filter(([type]) => type === "entity.changed")).toEqual([
      ["entity.changed", { kind: "task", id: first.id, op: "created" }],
    ]);
  });
  test("A01/ACC-TK-01 创建 agent 任务：status=open，frontmatter 与 <task> 区段符合模型，不启动任何进程", async () => {
    const { svc, root, events } = setup();
    const t = await svc.create(
      w({
        title: "整理研究摘要",
        type: "agent",
        body: "需求正文，参考 [[Research/]]",
        due: "2026-11-11",
        tags: ["#周报", "周报", " 接口 "],
        execution: agentExec,
      }),
      desktop,
    );
    expect(t).toMatchObject({
      type: "agent",
      status: "open",
      completedAt: null,
      inputRevision: 1,
      due: "2026-11-11",
      tags: ["周报", "接口"],
      origin: { kind: "desktop" },
      body: "需求正文，参考 [[Research/]]",
      execution: agentExec,
    });
    const text = readFileSync(path.join(root, t.path), "utf8");
    expect(text).toContain("schema: 3");
    expect(text).toContain("status: open");
    expect(text).toContain("type: agent");
    expect(text).toMatch(/<task>\n\n需求正文，参考 \[\[Research\/\]\]\n\n<\/task>/);
    expect(text).not.toContain("completed:");
    expect(readdirSync(path.join(root, ".huhu/tasks/items"))).toHaveLength(1);
    expect(existsSync(path.join(root, ".huhu/automations/task-runs"))).toBe(false);
    expect(events).toContainEqual(["entity.changed", { kind: "task", id: t.id, op: "created" }]);
  });

  test("A02/E01 标签规范化与“全部匹配”筛选；外部修改 tags 后正确显示", async () => {
    const { svc, root } = setup();
    const a = await svc.create(w({ title: "a", tags: ["周报", "接口"] }), desktop);
    await svc.create(w({ title: "b", tags: ["周报"] }), desktop);
    await svc.create(w({ title: "c" }), desktop);
    expect(
      svc
        .list({ tags: ["周报"] })
        .map((t) => t.title)
        .sort(),
    ).toEqual(["a", "b"]);
    expect(svc.list({ tags: ["周报", "接口"] }).map((t) => t.title)).toEqual(["a"]);
    expect(svc.list({ tags: [] })).toHaveLength(3);
    expect(svc.list({ tags: ["周"] })).toHaveLength(0); // 逐字相等，不做前缀匹配
    const f = path.join(root, a.path);
    writeFileSync(f, readFileSync(f, "utf8").replace(/tags:[^]*?\n(?=\w)/, "tags: ['#新标签', ' 接口 ', 新标签]\n"));
    expect(svc.read(a.id).tags).toEqual(["新标签", "接口"]);
  });

  test("完成并发重交只写一次，过期重开拒绝，重开清空完成时刻", async () => {
    const { svc, events, setNow } = setup();
    const task = await svc.create(w({ title: "人工" }), desktop);
    const [done, concurrent] = await Promise.all([
      svc.setStatus(task.id, "completed", task.version),
      svc.setStatus(task.id, "completed", task.version),
    ]);
    expect(done).toMatchObject({ status: "completed", completedAt: "2026-11-10T12:00:00Z", inputRevision: 1 });
    expect(concurrent).toEqual(done);
    setNow("2026-11-10T12:00:20Z");
    expect(await svc.setStatus(task.id, "completed", task.version)).toEqual(done);
    await expect(svc.setStatus(task.id, "open", task.version)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const reopened = await svc.setStatus(task.id, "open", done.version);
    expect(reopened).toMatchObject({ status: "open", completedAt: null, inputRevision: 1 });
    expect(reopened.comments.map(({ event }) => event)).toEqual(["close", "reopen"]);
    expect(events.filter(([type]) => type === "task.statusChanged")).toEqual([
      ["task.statusChanged", { taskId: task.id, from: "open", to: "completed" }],
      ["task.statusChanged", { taskId: task.id, from: "completed", to: "open" }],
    ]);
  });

  test.each([true, false])("Agent 重开为 open，有派发占用 %s 时按原意图继续", async (occupied) => {
    const { svc } = setup("2026-11-10T12:00:00Z", { hasDispatchOccupancy: () => occupied });
    const a = await svc.create(w({ type: "agent", body: "x", execution: agentExec }), desktop);
    const done = await svc.setStatus(a.id, "completed", a.version);
    const reopened = await svc.setStatus(a.id, "open", done.version);
    expect(reopened).toMatchObject({
      status: "open",
      completedAt: null,
      inputRevision: occupied ? 1 : 2,
      inputHash: a.inputHash,
    });
    expect(await svc.setStatus(a.id, "open", done.version)).toEqual(reopened);
  });

  test("A06/B09 只替换 <task> 区段：评论与区段外内容保持；编辑时评论到达，保存不丢评论", async () => {
    const { svc, root } = setup();
    const t = await svc.create(w({ title: "A", body: "旧要求" }), desktop);
    const withComment = (
      await svc.addComment(t.id, {
        id: "c1",
        at: "2026-11-10T12:01:00Z",
        source: "human",
        author: "我",
        body: "一条评论",
      })
    ).comment;
    expect(withComment.id).toBe("c1");
    // 用户在表单里基于旧快照编辑（t.version 已过期），但 <task> 与 execution 没有被别人改过 → 补丁照常生效
    const saved = await svc.update(t.id, t.version, { body: "新要求 [[设计/接口.md]]" }, t.inputHash);
    expect(saved.body).toBe("新要求 [[设计/接口.md]]");
    expect(saved.comments.map((c) => c.id)).toEqual(["c1"]);
    expect(saved.inputRevision).toBe(2);
    // 没有 baseInputHash 时仍按版本冲突处理
    const t2 = await svc.create(w({ title: "B" }), desktop);
    await svc.addComment(t2.id, { id: "c1", at: "2026-11-10T12:01:00Z", source: "human", body: "x" });
    await expect(svc.update(t2.id, t2.version, { title: "B2" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    // 区段外与未知键逐字节保持
    const f = path.join(root, saved.path);
    writeFileSync(
      f,
      readFileSync(f, "utf8")
        .replace("\n<task>", "\n区段外的话\n\n<task>")
        .replace("title:", "customKey: 保留我\ntitle:"),
    );
    const after = svc.read(saved.id);
    const changed = await svc.update(after.id, after.version, { body: "再改一次" });
    const text = readFileSync(path.join(root, changed.path), "utf8");
    expect(text).toContain("区段外的话");
    expect(text).toContain("customKey: 保留我");
    expect(text).toContain("一条评论");
  });

  test("A07 结构问题：缺失 <task> 的文件报文件级问题，不可派发，但仍可查看和关闭", async () => {
    const { svc, root } = setup();
    const t = await svc.create(w({ type: "agent", body: "x", execution: agentExec }), desktop);
    const f = path.join(root, t.path);
    writeFileSync(f, readFileSync(f, "utf8").replace("<task>", "<tsk>"));
    const bad = svc.read(t.id);
    expect(bad.problems.length).toBeGreaterThan(0);
    expect(bad.dispatchBlockers.join()).toContain("结构");
    const closed = await svc.setStatus(t.id, "completed", bad.version);
    expect(closed.status).toBe("completed");
  });

  test("§3.4 引用：解析 <task> 与评论中的 [[路径]]，标注是否存在；文件夹以 / 结尾；越界引用阻止派发", async () => {
    const { svc, root } = setup();
    mkdirSync(path.join(root, "设计"), { recursive: true });
    writeFileSync(path.join(root, "设计/接口.md"), "x");
    const t = await svc.create(
      w({
        type: "agent",
        body: "参考 [[设计/接口.md]]、[[设计/]]、[[缺失.md]]，代码里的 `[[忽略.md]]`",
        execution: agentExec,
      }),
      desktop,
    );
    expect(t.references.map((r) => [r.path, r.kind, r.exists])).toEqual([
      ["设计/接口.md", "file", true],
      ["设计/", "folder", true],
      ["缺失.md", "file", false],
    ]);
    const c = await svc.addComment(t.id, {
      id: "c1",
      at: "2026-11-10T12:00:00Z",
      source: "human",
      body: "还有 [[../越界.md]]",
    });
    expect(c.added).toBe(true);
    const after = svc.read(t.id);
    expect(after.dispatchBlockers.some((b) => b.includes("引用越界"))).toBe(true);
  });

  test("A03 agent 任务缺少执行配置或内容时给出不可派发原因", async () => {
    const { svc } = setup();
    const noExec = await svc.create(w({ type: "agent", body: "x" }), desktop);
    expect(noExec.dispatchBlockers).toEqual(["没有选择工作目录（Space）", "没有选择 CLI"]);
    const empty = await svc.create(w({ type: "agent", execution: agentExec }), desktop);
    expect(empty.dispatchBlockers).toContain("任务内容为空");
    const ok = await svc.create(w({ type: "agent", body: "x", execution: agentExec }), desktop);
    expect(ok.dispatchBlockers).toEqual([]);
  });

  test("评论：按 id 去重；评论与标签不改变 inputRevision / inputHash", async () => {
    const { svc } = setup();
    const t = await svc.create(w({ type: "agent", body: "x", execution: agentExec }), desktop);
    const r1 = await svc.addComment(t.id, {
      id: "run-1-q-q1",
      at: "2026-11-10T12:00:00Z",
      source: "agent",
      run: "run-1",
      ask: "q1",
      body: "以哪套为准？",
    });
    const r2 = await svc.addComment(t.id, {
      id: "run-1-q-q1",
      at: "2026-11-10T12:00:05Z",
      source: "agent",
      body: "重复写入",
    });
    expect([r1.added, r2.added]).toEqual([true, false]);
    const tagged = await svc.update(t.id, svc.read(t.id).version, { tags: ["新"] });
    expect(tagged.inputRevision).toBe(1);
    expect(tagged.inputHash).toBe(t.inputHash);
    expect(tagged.comments).toHaveLength(1);
    expect(tagged.comments[0]).toMatchObject({ source: "agent", run: "run-1", ask: "q1" });
  });

  test("分类与搜索；排序：未完成、已完成，再按截止日", async () => {
    const { svc } = setup();
    const { folder } = await svc.folders.create({ parentId: null, name: "HUHU" });
    const mk = (title: string, due: string | null, folderId: string | null = null) =>
      svc.create(w({ title, due, folderId }), desktop);
    await mk("今天的", "2026-11-10");
    await mk("后天的", "2026-11-12", folder.id);
    await mk("下月的", "2026-12-20");
    await mk("无期限", null);
    expect(svc.list({ category: "today" }).map((t) => t.title)).toEqual(["今天的"]);
    expect(svc.list({ category: "next" }).map((t) => t.title)).toEqual(["今天的", "后天的", "下月的", "无期限"]);
    expect(svc.list({ query: "huhu" }).map((t) => t.title)).toEqual(["后天的"]);
    expect(svc.list().map((t) => t.title)).toEqual(["今天的", "后天的", "下月的", "无期限"]);
    const t = svc.list({ query: "无期限" })[0]!;
    await svc.setStatus(t.id, "completed", t.version);
    expect(svc.list({ category: "completed" })).toHaveLength(1);
    expect(svc.list({ status: ["open"] })).toHaveLength(3);
  });

  test("新建空夹和同名子夹，改名与跨级移动立即刷新路径、计数、查询和标签", async () => {
    const { svc, root } = setup();
    const make = async (parentId: string | null, name: string) => (await svc.folders.create({ parentId, name })).folder;
    const work = await make(null, "  工作  ");
    const home = await make(null, "家庭");
    const site = await make(work.id, "网站");
    const otherSite = await make(home.id, "网站");
    expect(svc.folderTree()).toMatchObject({
      root: { id: null, openCount: 0 },
      folders: [
        { id: work.id, path: ["工作"], directOpenCount: 0, openCount: 0 },
        { id: site.id, path: ["工作", "网站"], openCount: 0 },
        { id: home.id, path: ["家庭"], openCount: 0 },
        { id: otherSite.id, path: ["家庭", "网站"], openCount: 0 },
      ],
    });
    const first = await svc.create(
      w({
        title: "改版",
        type: "agent",
        execution: agentExec,
        body: "预览稿",
        tags: ["交付", "本周"],
        folderId: site.id,
      }),
      desktop,
    );
    const second = await svc.create(w({ title: "备份", tags: ["交付"], folderId: otherSite.id }), desktop);
    const unsorted = await svc.create(w({ title: "根待办" }), desktop);
    await svc.addComment(first.id, { id: "original", at: "2026-11-10T12:01:00Z", source: "human", body: "保留评论" });
    expect(svc.list({ folderId: null }).map(({ id }) => id)).toEqual([unsorted.id]);
    expect(svc.list({ folderId: work.id })).toEqual([]);
    expect(svc.list({ folderId: work.id, includeDescendants: true }).map(({ id }) => id)).toEqual([first.id]);
    expect(
      svc
        .list({ tags: ["交付"] })
        .map(({ id }) => id)
        .sort(),
    ).toEqual([first.id, second.id].sort());
    expect(svc.list({ tags: ["交付", "本周"] }).map(({ id }) => id)).toEqual([first.id]);
    expect(svc.list({ query: "工作 网站 预览" }).map(({ id }) => id)).toEqual([first.id]);
    expect(svc.folderTree()).toMatchObject({
      root: { directOpenCount: 1, openCount: 3 },
      folders: [
        { id: work.id, directOpenCount: 0, openCount: 1 },
        { id: site.id, directOpenCount: 1, openCount: 1 },
        { id: home.id, directOpenCount: 0, openCount: 1 },
        { id: otherSite.id, directOpenCount: 1, openCount: 1 },
      ],
    });
    await svc.folders.update({ id: site.id, expectedVersion: site.version, patch: { name: "网站改版", icon: "code" } });
    const { folder: renamed } = await svc.folders.update({
      id: work.id,
      expectedVersion: work.version,
      patch: { name: "设计" },
    });
    await svc.folders.move({ id: work.id, expectedVersion: renamed.version, parentId: home.id });
    expect(svc.read(first.id)).toMatchObject({ folderPath: ["家庭", "设计", "网站改版"] });
    expect(svc.list({ query: "家庭 改版 预览" }).map(({ id }) => id)).toEqual([first.id]);
    expect(svc.folderTree().folders.find(({ id }) => id === home.id)).toMatchObject({
      openCount: 2,
      directOpenCount: 0,
    });

    const current = svc.read(first.id);
    const moved = await svc.update(first.id, current.version, { folderId: home.id, order: 1 });
    expect(moved).toMatchObject({
      id: first.id,
      path: first.path,
      inputRevision: first.inputRevision,
      inputHash: first.inputHash,
      folderPath: ["家庭"],
      order: 1,
      comments: [{ id: "original" }],
    });
    expect(readFileSync(path.join(root, first.path), "utf8")).toContain(`folderId: ${home.id}`);
    expect(svc.folderTree().folders.find(({ id }) => id === home.id)).toMatchObject({
      openCount: 2,
      directOpenCount: 1,
    });
    const closed = await svc.setStatus(first.id, "completed", moved.version);
    expect(closed.folderId).toBe(home.id);
    expect(svc.folderTree().folders.find(({ id }) => id === home.id)).toMatchObject({
      openCount: 1,
      directOpenCount: 0,
    });
  });

  test("排序锚点与显式顺序保持同级顺序，任务同值按 ID 排序", async () => {
    const { svc } = setup();
    const { folder: a } = await svc.folders.create({ parentId: null, name: "A" });
    const { folder: b } = await svc.folders.create({ parentId: null, name: "B", placement: { beforeId: a.id } });
    expect(svc.folderTree().folders.map(({ id }) => id)).toEqual([b.id, a.id]);
    await svc.folders.update({ id: b.id, expectedVersion: b.version, patch: { placement: { order: 5 } } });
    expect(svc.folderTree().folders.map(({ id }) => id)).toEqual([a.id, b.id]);
    const a1 = await svc.create(w({ title: "倒数", folderId: a.id, order: 8 }), desktop);
    const a2 = await svc.create(w({ title: "原序一", folderId: a.id, order: 1 }), desktop);
    const a3 = await svc.create(w({ title: "原序二", folderId: a.id, order: 1 }), desktop);
    expect(svc.list({ folderId: a.id }).map(({ id }) => id)).toEqual([...[a2.id, a3.id].sort(), a1.id]);
    await svc.update(a1.id, a1.version, { order: 0 });
    expect(svc.list({ folderId: a.id })[0]?.id).toBe(a1.id);
  });

  test("连续九次创建分配 0–8，重新打开、改名及移动保持各自色号", async () => {
    const { svc, deps, root, events } = setup();
    const created = [];
    for (let slot = 0; slot < 9; slot++)
      created.push((await svc.folders.create({ name: `分类 ${slot}`, parentId: null })).folder);
    expect(created.map(({ colorSlot }) => colorSlot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);

    const reopened = new TasksService(deps);
    const first = created[0]!;
    const ninth = created[8]!;
    expect(reopened.folderTree().folders.map(({ colorSlot }) => colorSlot)).toEqual(
      created.map(({ colorSlot }) => colorSlot),
    );
    const renamed = await reopened.folders.update({
      id: ninth.id,
      expectedVersion: ninth.version,
      patch: { name: "改名" },
    });
    const moved = await reopened.folders.move({
      id: ninth.id,
      parentId: first.id,
      expectedVersion: renamed.folder.version,
    });
    expect(moved.folder.colorSlot).toBe(8);
    expect(svc.folderTree().folders.find(({ id }) => id === ninth.id)).toMatchObject({
      path: [first.name, "改名"],
      colorSlot: 8,
    });
    expect(JSON.parse(readFileSync(path.join(root, TASK_FOLDERS_PATH), "utf8"))).toMatchObject({ nextColorSlot: 9 });
    expect(events.at(-1)).toEqual(["entity.changed", { kind: "task-folder", id: ninth.id, op: "updated" }]);
  });

  test("失败和版本冲突不耗号，并发用相同树版本只成功一次", async () => {
    const { svc, root, events } = setup();
    const { treeVersion } = await svc.folders.create({ name: "起点", parentId: null });
    const file = path.join(root, TASK_FOLDERS_PATH);
    const before = readFileSync(file);
    const create = (name: string) => svc.folders.create({ name, parentId: null, expectedTreeVersion: treeVersion });

    await expect(create("起点")).rejects.toMatchObject({ code: "NAME_CONFLICT" });
    const rejected = svc.folders.create({ name: "写入失败", parentId: null, expectedTreeVersion: treeVersion }, () => {
      throw new Error("写入失败");
    });
    await expect(rejected).rejects.toThrow("写入失败");
    expect(readFileSync(file)).toEqual(before);
    expect(events).toHaveLength(1);

    const [accepted, stale] = await Promise.allSettled([create("先写入"), create("稍后重试")]);
    expect(accepted).toMatchObject({ status: "fulfilled", value: { folder: { colorSlot: 1 } } });
    expect(stale).toMatchObject({ status: "rejected", reason: { code: "VERSION_CONFLICT" } });
    expect(svc.folders.snapshot().nextColorSlot).toBe(2);
    const retry = await svc.folders.create({
      name: "稍后重试",
      parentId: null,
      expectedTreeVersion: svc.folderTree().treeVersion,
    });
    expect(retry.folder.colorSlot).toBe(2);
    expect(svc.folders.snapshot().nextColorSlot).toBe(3);
  });

  test("仅存在旧索引时根保留原归属，在新树建立后只因显式归类改任务", async () => {
    const { svc, deps, root } = setup();
    const task = await svc.create(w(), desktop);
    const taskPath = path.join(root, task.path);
    const oldFolder = {
      id: "old-work",
      name: "旧分类",
      parentId: null,
      order: 0,
      color: "blue",
      icon: null,
      version: "v1",
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
    const oldIndex = ".huhu/tasks/folders.json";
    const indexBytes = Buffer.from(JSON.stringify({ schema: 1, folders: [oldFolder] }) + "\n");
    await deps.files.write(oldIndex, indexBytes, { expectedVersion: null });
    const taskBytes = Buffer.from(
      readFileSync(taskPath, "utf8").replace("folderId: null", `folderId: ${oldFolder.id}`),
    );
    writeFileSync(taskPath, taskBytes);

    expect(svc.folderTree()).toEqual({
      treeVersion: null,
      root: { id: null, openCount: 1, directOpenCount: 0 },
      folders: [],
    });
    expect(svc.list({ folderId: null, includeDescendants: true })).toMatchObject([
      { id: task.id, folderId: oldFolder.id },
    ]);
    const orphan = svc.read(task.id);
    expect(orphan).toMatchObject({
      folderId: oldFolder.id,
      folderPath: [],
      folderProblem: expect.stringContaining(oldFolder.id),
    });
    const { folder } = await svc.folders.create({ name: oldFolder.name, parentId: null });
    expect(folder.colorSlot).toBe(0);
    expect(folder.id).not.toBe(oldFolder.id);
    expect(readFileSync(taskPath)).toEqual(taskBytes);
    expect(svc.list({ folderId: folder.id, includeDescendants: true })).toEqual([]);
    expect(await svc.update(task.id, orphan.version, { folderId: folder.id })).toMatchObject({
      folderId: folder.id,
      folderPath: [oldFolder.name],
      folderProblem: null,
    });
    expect(readFileSync(path.join(root, oldIndex))).toEqual(indexBytes);
  });

  test("重读察觉分类文件版本变化，损坏新树在读取和写入时都保全原字节", async () => {
    const { svc, root } = setup();
    const { folder, treeVersion } = await svc.folders.create({ name: "初始分类", parentId: null });
    const file = path.join(root, TASK_FOLDERS_PATH);
    const changed = { schema: 1, nextColorSlot: 1, folders: [{ ...folder, name: "外部改名" }] };
    writeFileSync(file, JSON.stringify(changed));
    const refreshed = svc.folderTree();
    expect(refreshed.treeVersion).not.toBe(treeVersion);
    expect(refreshed.folders).toMatchObject([{ path: ["外部改名"], colorSlot: 0 }]);
    for (const contents of [
      "{broken",
      JSON.stringify({ ...changed, nextColorSlot: 0 }),
      JSON.stringify({ ...changed, folders: [...changed.folders, { ...folder, id: "second", name: "另一分类" }] }),
    ]) {
      writeFileSync(file, contents);
      expect(() => svc.folderTree()).toThrow(
        expect.objectContaining({
          code: "WRITE_PARTIAL",
          details: { path: TASK_FOLDERS_PATH, reason: expect.any(String) },
        }),
      );
      await expect(svc.folders.create({ name: "拒绝覆盖", parentId: null })).rejects.toMatchObject({
        code: "WRITE_PARTIAL",
      });
      expect(readFileSync(file, "utf8")).toBe(contents);
    }
  });

  test("同 Vault 的两个服务并发互连只提交一条边，幂等重交保持磁盘字节和事件数", async () => {
    const { svc, deps, root, events } = setup();
    const second = new TasksService(deps);
    const a = await svc.create(w({ title: "A" }), desktop);
    const b = await svc.create(w({ title: "B" }), desktop);
    const { graphVersion } = svc.dependencyGraph();
    const pair = [
      { beforeId: a.id, afterId: b.id },
      { beforeId: b.id, afterId: a.id },
    ];
    const writes = await Promise.allSettled(
      pair.map((edge, index) =>
        (index ? second : svc).editDependency({ ...edge, expectedGraphVersion: graphVersion }, "add"),
      ),
    );
    expect(writes.filter((write) => write.status === "fulfilled")).toHaveLength(1);
    expect(writes.filter((write) => write.status === "rejected")).toEqual([
      expect.objectContaining({ reason: expect.objectContaining({ code: "VERSION_CONFLICT" }) }),
    ]);
    const current = second.dependencyGraph();
    expect(current.graphVersion).not.toBe(graphVersion);
    expect(current.edges).toHaveLength(1);
    const [beforeId, afterId] = current.edges[0]!;
    const dependent = svc.read(afterId);
    expect(dependent).toMatchObject({ readiness: "waiting", prerequisiteIds: [beforeId], inputRevision: 1 });
    const target = path.join(root, dependent.path);
    const bytes = readFileSync(target);
    const eventCount = events.length;
    expect(await svc.editDependency({ beforeId, afterId, expectedGraphVersion: current.graphVersion }, "add")).toEqual({
      graphVersion: current.graphVersion,
      changed: false,
    });
    expect(
      await svc.editDependency(
        { beforeId: afterId, afterId: beforeId, expectedGraphVersion: current.graphVersion },
        "remove",
      ),
    ).toEqual({ graphVersion: current.graphVersion, changed: false });
    expect(readFileSync(target)).toEqual(bytes);
    expect(events).toHaveLength(eventCount);
    await expect(
      svc.editDependency({ beforeId: afterId, afterId: beforeId, expectedGraphVersion: current.graphVersion }, "add"),
    ).rejects.toMatchObject({ details: { cycle: [afterId, beforeId, afterId] } });
    const removed = await svc.editDependency(
      { beforeId, afterId, expectedGraphVersion: current.graphVersion },
      "remove",
    );
    expect(removed).toMatchObject({ changed: true });
    expect(removed.graphVersion).not.toBe(current.graphVersion);
    expect(svc.dependencyGraph()).toEqual({ graphVersion: removed.graphVersion, edges: [] });
    expect(svc.read(afterId)).toMatchObject({
      readiness: "ready",
      prerequisiteIds: [],
      inputRevision: dependent.inputRevision,
      inputHash: dependent.inputHash,
    });
  });

  test("未显式调整顺序时改分类和截止日保留原排序，重读后仍按依赖解锁", async () => {
    const { svc, deps, root } = setup();
    const { folder } = await svc.folders.create({ parentId: null, name: "交付" });
    const before = await svc.create(w({ title: "准备" }), desktop);
    const task = await svc.create(
      w({ title: "交付", order: 41, prerequisiteIds: [before.id], availableAt: "2099-01-01T00:00:00Z" }),
      desktop,
    );
    const edited = await svc.update(task.id, task.version, { folderId: folder.id, due: "2026-11-10" });
    expect(edited).toMatchObject({ order: 41, readiness: "waiting" });
    expect(readFileSync(path.join(root, task.path), "utf8")).not.toContain("startAt");
    const done = await svc.setStatus(before.id, "completed", before.version);
    const reopened = new TasksService(deps);
    expect(reopened.list({ category: "next", folderId: folder.id })).toMatchObject([
      { id: task.id, order: 41, readiness: "ready" },
    ]);
    await reopened.setStatus(before.id, "open", done.version);
    expect(reopened.list({ category: "next", folderId: folder.id })).toEqual([]);
    expect(reopened.read(task.id)).toMatchObject({
      order: 41,
      readiness: "waiting",
      waitingReasons: [expect.stringContaining(before.id)],
    });
  });

  test("跨夹前置完成立即解锁，重开恢复等待且不改变已完成后续", async () => {
    const { svc } = setup();
    const { folder: first } = await svc.folders.create({ parentId: null, name: "准备" });
    const { folder: second } = await svc.folders.create({ parentId: null, name: "交付" });
    const a = await svc.create(w({ title: "A", folderId: first.id, body: "普通 [[关联]]" }), desktop);
    const b = await svc.create(w({ title: "B", folderId: second.id, prerequisiteIds: [a.id, a.id] }), desktop);
    const c = await svc.create(w({ title: "C", due: "2026-11-10", prerequisiteIds: [b.id] }), desktop);
    const d = await svc.create(
      w({ title: "D", prerequisiteIds: [b.id], availableAt: "2026-11-11T00:00:00Z" }),
      desktop,
    );
    expect(svc.list({ category: "next", folderId: first.id })).toMatchObject([
      {
        id: a.id,
        effectiveDue: "2026-11-10",
        effectiveDueSourceId: c.id,
        unlocksCount: 1,
        nextGroup: "today",
        prerequisiteIds: [],
      },
    ]);
    expect(svc.list({ category: "today" }).map(({ id }) => id)).toEqual([c.id]);
    expect(b.prerequisiteIds).toEqual([a.id]);
    await expect(svc.setStatus(b.id, "completed", "stale")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(svc.setStatus(b.id, "completed", b.version)).rejects.toMatchObject({
      details: { reason: "early_completion_required", reasons: [expect.stringContaining(a.id)] },
    });
    const done = await svc.setStatus(b.id, "completed", b.version, svc.readCurrent(b.id).waitingReasons);
    expect(await svc.setStatus(b.id, "completed", b.version)).toEqual(done);
    expect(svc.read(a.id)).toMatchObject({ status: "open", effectiveDue: null });
    expect(svc.read(c.id).readiness).toBe("ready");
    const closed = await svc.setStatus(c.id, "completed", c.version);
    expect(svc.read(d.id)).toMatchObject({
      readiness: "ready",
      nextGroup: "none",
      availableAt: "2026-11-11T00:00:00.000Z",
    });
    await svc.setStatus(b.id, "open", done.version);
    expect(svc.read(d.id).readiness).toBe("waiting");
    expect(svc.read(c.id)).toMatchObject({ status: "completed", completedAt: closed.completedAt });
    expect(svc.read(b.id)).toMatchObject({
      inputRevision: b.inputRevision,
      inputHash: b.inputHash,
      waitingReasons: [expect.stringContaining(a.id)],
    });
  });

  test("三节点环、自环和无法读取的前置返回原因", async () => {
    const { svc, deps, root } = setup();
    const a = await svc.create(w({ title: "A" }), desktop);
    const b = await svc.create(w({ title: "B", prerequisiteIds: [a.id] }), desktop);
    const c = await svc.create(
      w({ title: "C", type: "agent", body: "执行", execution: agentExec, prerequisiteIds: [b.id] }),
      desktop,
    );
    const edit = (beforeId: string, afterId: string) =>
      svc.editDependency({ beforeId, afterId, expectedGraphVersion: svc.dependencyGraph().graphVersion }, "add");
    await expect(edit(c.id, a.id)).rejects.toMatchObject({
      code: "INVALID_INPUT",
      details: { cycle: [c.id, a.id, b.id, c.id] },
    });
    await expect(edit(a.id, a.id)).rejects.toMatchObject({ details: { cycle: [a.id, a.id] } });
    await expect(svc.create(w({ prerequisiteIds: ["别的 Vault"] }), desktop)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    const files = new VaultFiles(root, undefined, true);
    const readonly = new TasksService({ ...deps, files });
    await expect(
      readonly.editDependency({ beforeId: a.id, afterId: c.id, expectedGraphVersion: c.graphVersion }, "add"),
    ).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    const file = path.join(root, b.path);
    writeFileSync(file, readFileSync(file, "utf8").replace("<task>", "<broken>"));
    expect(agentDispatchBlocker(svc.read(c.id))).toContain(b.id);
    rmSync(file);
    expect(svc.read(c.id)).toMatchObject({ readiness: "broken", dependencyProblems: [expect.stringContaining(b.id)] });
    expect(svc.list({ category: "next" }).map(({ id }) => id)).not.toContain(c.id);
  });

  test("复制分类子树仅复制普通模板与内部边，编号重名，隔离授权、评论和运行", durableIO, async () => {
    const { svc, repo, root } = setup();
    const { folder } = await svc.folders.create({ parentId: null, name: "流程", icon: "code" });
    const { folder: nextFolder } = await svc.folders.create({ parentId: null, name: "后面的同级分类" });
    const { folder: inner } = await svc.folders.create({ parentId: folder.id, name: "交付" });
    const outside = await svc.create(w({ title: "外部前置" }), desktop);
    const first = await svc.create(
      w({ title: "准备", order: 7, body: "原稿", folderId: folder.id, prerequisiteIds: [outside.id] }),
      desktop,
    );
    const second = await svc.create(
      w({
        title: "执行",
        order: 8,
        folderId: inner.id,
        type: "agent",
        body: "执行正文",
        tags: ["试运行"],
        due: "2026-11-10",
        execution: agentExec,
        prerequisiteIds: [first.id],
      }),
      desktop,
    );
    const following = await svc.create(w({ title: "外部后续", prerequisiteIds: [second.id] }), desktop);
    await svc.setStatus(first.id, "completed", first.version, svc.readCurrent(first.id).waitingReasons);
    await svc.authorizeMcp(
      second.id,
      second.version,
      [{ sourceId: "builtin", upstreamIdentity: "tasks.read", sourceRevision: null }],
      new AbortController().signal,
    );
    await svc.addComment(second.id, { id: "c1", at: "2026-11-10T12:00:00Z", body: "仅在原件", source: "human" });
    const marker = path.join(root, ".huhu", "tasks", "bindings-note");
    mkdirSync(path.dirname(marker), { recursive: true });
    writeFileSync(marker, second.id);
    const firstCopy = await svc.batch.copy({ folderId: folder.id }, desktop, () => {});
    const laterCopy = await svc.batch.copy({ folderId: folder.id }, desktop, () => {});
    expect(firstCopy).toMatchObject({ name: "流程 副本", folderCount: 2, taskCount: 2 });
    expect(svc.folders.snapshot().byId.get(firstCopy.folderId)).toMatchObject({
      name: "流程 副本",
      colorSlot: 3,
      icon: "code",
    });
    expect(svc.folders.snapshot().byId.get(laterCopy.folderId)?.name).toBe("流程 副本 2");
    expect(
      svc.folders
        .snapshot()
        .ordered.filter(({ parentId }) => parentId === null)
        .map(({ id }) => id),
    ).toEqual([folder.id, laterCopy.folderId, firstCopy.folderId, nextFolder.id]);
    expect(svc.folders.snapshot().byId.get(nextFolder.id)?.version).not.toBe(nextFolder.version);
    const copied = svc.list({ folderId: firstCopy.folderId, includeDescendants: true });
    const [a, b] = copied;
    expect(a).toMatchObject({
      title: "准备",
      body: "原稿",
      order: 7,
      status: "open",
      completedAt: null,
      inputRevision: 1,
      prerequisiteIds: [],
      comments: [],
    });
    expect(a?.id).not.toBe(first.id);
    expect(b).toMatchObject({
      title: "执行",
      order: 8,
      type: "agent",
      body: "执行正文",
      tags: ["试运行"],
      due: "2026-11-10",
      folderPath: ["流程 副本", "交付"],
      prerequisiteIds: [a!.id],
      dependentIds: [],
      comments: [],
      execution: { ...agentExec, target: { mode: "new" } },
    });
    expect(b?.mcpAuthorization).toBeUndefined();
    expect(svc.read(following.id).prerequisiteIds).toEqual([second.id]);
    expect(readFileSync(marker, "utf8")).toBe(second.id);
    expect(repo.operations.list("tasks-mutation-").map(({ state }) => state)).toEqual(["committed", "committed"]);

    const { folder: destination } = await svc.folders.create({ parentId: null, name: "复制目标" });
    const { folder: existing } = await svc.folders.create({ parentId: destination.id, name: "已有分类" });
    const movedCopy = await svc.batch.copy({ folderId: folder.id, parentId: destination.id }, desktop, () => {});
    expect(
      svc.folders
        .snapshot()
        .ordered.filter(({ parentId }) => parentId === destination.id)
        .map(({ id }) => id),
    ).toEqual([existing.id, movedCopy.folderId]);
  });

  test("批量串联对叠加后的全图预检，完成确认和移动经多文件提交", async () => {
    const { svc, repo } = setup();
    const c = await svc.create(w({ title: "C" }), desktop);
    const a = await svc.create(w({ title: "A", prerequisiteIds: [c.id] }), desktop);
    const b = await svc.create(w({ title: "B" }), desktop);
    const selected = (...ids: string[]) => ids.map((id) => ({ id, expectedVersion: svc.read(id).version }));
    const before = svc.dependencyGraph();
    await expect(
      svc.batch.chain({ tasks: selected(a.id, b.id, c.id), expectedGraphVersion: before.graphVersion }),
    ).rejects.toMatchObject({ details: { cycle: expect.arrayContaining([a.id, b.id, c.id]) } });
    await expect(svc.batch.setStatus({ tasks: selected(a.id, b.id), status: "completed" })).rejects.toMatchObject({
      details: { waiting: [{ id: a.id, reasons: expect.any(Array) }] },
    });
    expect(svc.dependencyGraph()).toEqual(before);
    expect(svc.read(b.id).version).toBe(b.version);
    expect(repo.operations.list("tasks-mutation-")).toEqual([]);
    await expect(svc.batch.chain({ tasks: selected(c.id, b.id, a.id) })).resolves.toMatchObject({
      changedIds: [b.id, a.id],
    });
    const confirmedEarlyTasks = [a, b].map(({ id }) => ({ id, reasons: svc.read(id).waitingReasons }));
    const status = await svc.batch.setStatus({ tasks: selected(a.id, b.id), status: "completed", confirmedEarlyTasks });
    expect(status.changedIds).toEqual([a.id, b.id]);
    expect(svc.read(c.id).status).toBe("open");
    const { folder } = await svc.folders.create({ parentId: null, name: "整理" });
    await svc.batch.move({ tasks: selected(a.id, b.id), folderId: folder.id });
    expect(svc.read(a.id)).toMatchObject({
      path: a.path,
      inputRevision: a.inputRevision,
      status: "completed",
      folderId: folder.id,
    });
    await expect(
      svc.batch.move({ tasks: [{ id: a.id, expectedVersion: "stale" }], folderId: null }),
    ).rejects.toMatchObject({ details: { taskId: a.id } });
  });

  test("批量确认期间外部前置重开，只接受已披露的等待身份并拒绝全组", async () => {
    const { svc, repo } = setup();
    const predecessor = await svc.create(w({ title: "外部前置" }), desktop);
    const done = await svc.setStatus(predecessor.id, "completed", predecessor.version);
    const pending = await svc.create(w({ title: "待确认" }), desktop);
    const a = await svc.create(w({ title: "审核", prerequisiteIds: [pending.id] }), desktop);
    const b = await svc.create(w({ title: "原本可做", prerequisiteIds: [predecessor.id] }), desktop);
    expect(b.readiness).toBe("ready");
    await svc.setStatus(predecessor.id, "open", done.version);
    expect(svc.dependencyGraph().graphVersion).toBe(b.graphVersion);
    const tasks = [a, b].map(({ id, version }) => ({ id, expectedVersion: version }));
    const input = { tasks, status: "completed" as const, expectedGraphVersion: b.graphVersion };
    await expect(
      svc.batch.setStatus({ ...input, confirmedEarlyTasks: [{ id: a.id, reasons: a.waitingReasons }] }),
    ).rejects.toMatchObject({
      details: {
        reason: "early_completion_required",
        waiting: [
          { id: a.id, reasons: [expect.stringContaining(pending.id)] },
          { id: b.id, reasons: [expect.stringContaining("外部前置")] },
        ],
      },
    });
    expect(svc.read(a.id)).toMatchObject({ status: "open", version: a.version });
    expect(svc.read(b.id)).toMatchObject({ status: "open", version: b.version });
    expect(repo.operations.list("tasks-mutation-")).toEqual([]);
    await expect(
      svc.batch.setStatus({
        ...input,
        confirmedEarlyTasks: [a, b].map(({ id }) => ({ id, reasons: svc.read(id).waitingReasons })),
      }),
    ).resolves.toMatchObject({ changedIds: [a.id, b.id] });
  });

  test("同一任务新增前置等待原因时整组拒绝，重新披露后原因顺序不影响确认", async () => {
    const { svc, repo } = setup();
    const before = await svc.create(w({ title: "外部前置" }), desktop);
    const done = await svc.setStatus(before.id, "completed", before.version);
    const pending = await svc.create(w({ title: "待确认" }), desktop);
    const scheduled = await svc.create(w({ title: "审核", prerequisiteIds: [before.id, pending.id] }), desktop);
    const other = await svc.create(w({ title: "另一项" }), desktop);
    const input = {
      tasks: [scheduled, other].map(({ id, version }) => ({ id, expectedVersion: version })),
      status: "completed" as const,
    };
    expect(scheduled.waitingReasons).toEqual([expect.stringContaining(pending.id)]);
    await svc.setStatus(before.id, "open", done.version);
    const current = svc.read(scheduled.id);
    expect(current.version).toBe(scheduled.version);
    expect(current.waitingReasons).toHaveLength(2);
    expect(current.waitingReasons).toEqual(
      expect.arrayContaining([expect.stringContaining(before.id), ...scheduled.waitingReasons]),
    );
    await expect(
      svc.batch.setStatus({ ...input, confirmedEarlyTasks: [{ id: scheduled.id, reasons: scheduled.waitingReasons }] }),
    ).rejects.toMatchObject({
      details: {
        reason: "early_completion_required",
        waiting: [{ id: scheduled.id, reasons: current.waitingReasons }],
      },
    });
    expect(svc.read(scheduled.id).status).toBe("open");
    expect(svc.read(other.id).status).toBe("open");
    expect(repo.operations.list("tasks-mutation-")).toEqual([]);
    await expect(
      svc.batch.setStatus({
        ...input,
        confirmedEarlyTasks: [{ id: scheduled.id, reasons: current.waitingReasons.toReversed() }],
      }),
    ).resolves.toMatchObject({ changedIds: [scheduled.id, other.id] });
  });

  test("分类删除恢复遇树版本变化，任务清边后留下重新预览的原因与原恢复记录", async () => {
    const { svc, deps } = setup(undefined, { trash: async () => false });
    const { folder } = await svc.folders.create({ parentId: null, name: "要删除" });
    const task = await svc.create(w({ title: "前置", folderId: folder.id }), desktop);
    const after = await svc.create(w({ title: "保留任务", prerequisiteIds: [task.id] }), desktop);
    const remove = (plan: ReturnType<typeof svc.removal.preview>) => ({
      folderId: folder.id,
      expectedTreeVersion: plan.treeVersion,
      expectedGraphVersion: plan.graphVersion,
      tasks: plan.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
    });
    const options = { owner: "desktop" };
    const first = await svc.removal.folder(remove(svc.removal.preview(folder.id)), options);
    const refusal = first.items[0]!.result;
    if (refusal.status !== "confirm-permanent") throw new Error("预期拒收");
    await svc.folders.create({ parentId: null, name: "其他分类" });
    const last = await svc.removal.resume(
      {
        operationId: first.operationId,
        confirmations: [{ id: task.id, confirmation: { token: refusal.token, revision: refusal.revision } }],
      },
      options,
    );
    expect(last).toMatchObject({
      state: "partial",
      foldersRemoved: [],
      folderConflictReason: expect.stringContaining("分类未移除"),
      items: [{ result: { status: "removed" } }],
    });
    expect(svc.read(after.id)).toMatchObject({ prerequisiteIds: [], readiness: "ready" });
    const restarted = new TasksService(deps);
    expect(restarted.removal.list(options.owner)).toContainEqual(last);
    expect(restarted.folders.snapshot().byId.has(folder.id)).toBe(true);
    await expect(
      restarted.removal.folder(remove(restarted.removal.preview(folder.id)), options),
    ).resolves.toMatchObject({ state: "complete", foldersRemoved: [folder.id] });
    expect(
      restarted.removal.list(options.owner).find(({ operationId }) => operationId === first.operationId)
        ?.folderConflictReason,
    ).toBeUndefined();
  });

  test("夹内排序在稀疏分支也校验邻项版本，密集分支在提交前保持旧投影且只通知一次", async () => {
    const { svc, repo, events } = setup();
    const { folder } = await svc.folders.create({ parentId: null, name: "顺序" });
    const a = await svc.create(w({ title: "甲", folderId: folder.id, order: 10 }), desktop);
    const b = await svc.create(w({ title: "乙", folderId: folder.id, order: 11 }), desktop);
    const c = await svc.create(w({ title: "丙", folderId: folder.id, order: 30 }), desktop);
    const ids = () => svc.list({ folderId: folder.id }).map(({ id }) => id);
    const selection = (...items: (typeof a)[]) => items.map(({ id, version }) => ({ id, expectedVersion: version }));
    const updated = await svc.update(b.id, b.version, { order: 11, body: "外部修改决定位置的邻项" });
    await expect(
      svc.batch.reorder({ folderId: folder.id, tasks: selection(a, c, b), movedId: c.id }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT", details: { taskId: b.id } });
    expect(repo.operations.list("tasks-mutation-")).toEqual([]);
    const old = [a.id, b.id, c.id];
    const desired = [a.id, c.id, b.id];
    const run = repo.operations.run.bind(repo.operations);
    events.length = 0;
    const writes = vi.fn(() => expect(ids()).toEqual(desired));
    repo.onWritten = writes;
    vi.spyOn(repo.operations, "run").mockImplementationOnce((id, kind, steps, hooks) =>
      run(id, kind, steps, {
        ...hooks,
        afterStep: () => {
          expect(ids()).toEqual(old);
          expect(events).toEqual([]);
          expect(writes).not.toHaveBeenCalled();
        },
      }),
    );
    await expect(
      svc.batch.reorder({ folderId: folder.id, tasks: selection(a, c, updated), movedId: c.id }),
    ).resolves.toMatchObject({ changedIds: desired });
    expect(ids()).toEqual(desired);
    expect(writes).toHaveBeenCalledExactlyOnceWith([a.path, c.path, b.path]);
    expect(events.map(([, event]) => event)).toEqual(desired.map((id) => ({ kind: "task", id, op: "updated" })));
    expect(repo.operations.list("tasks-mutation-")).toMatchObject([
      { kind: "tasks-batch-reorder", state: "committed" },
    ]);
  });

  test("跨分类重排拒绝且原件字节不变，单项批更新只写所选任务", async () => {
    const { svc, repo, root } = setup();
    const { folder: a } = await svc.folders.create({ parentId: null, name: "A" });
    const { folder: child } = await svc.folders.create({ parentId: a.id, name: "a1" });
    const t1 = await svc.create(w({ title: "直属 A", folderId: a.id }), desktop);
    const t2 = await svc.create(w({ title: "直属 a1", folderId: child.id }), desktop);
    const sibling = await svc.create(w({ title: "A 内另一项", folderId: a.id }), desktop);
    const inputs = [t1, t2].map(({ id, version }) => ({ id, expectedVersion: version }));
    const originals = [t1, t2, sibling].map((task) => {
      const file = path.join(root, task.path);
      return { id: task.id, file, bytes: readFileSync(file) };
    });

    await expect(svc.batch.reorder({ folderId: a.id, tasks: inputs, movedId: t2.id })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    for (const { file, bytes } of originals) expect(readFileSync(file)).toEqual(bytes);
    expect(repo.operations.list("tasks-mutation-")).toEqual([]);

    await expect(
      svc.batch.setStatus({ tasks: inputs.filter(({ id }) => id === t2.id), status: "completed" }),
    ).resolves.toMatchObject({ changedIds: [t2.id] });
    expect(svc.read(t2.id)).toMatchObject({ status: "completed", folderId: child.id });
    for (const { file, bytes } of originals.filter(({ id }) => id !== t2.id)) expect(readFileSync(file)).toEqual(bytes);
  });

  test("排序提交过程中邻项发生外部变化时回滚全部本次改动", async () => {
    const { svc, repo, root } = setup(undefined, { watched: true });
    const a = await svc.create(w({ title: "甲", order: 5 }), desktop);
    const b = await svc.create(w({ title: "乙", order: 10 }), desktop);
    const c = await svc.create(w({ title: "丙", order: 20 }), desktop);
    const run = repo.operations.run.bind(repo.operations);
    const unchanged = path.join(root, b.path);
    vi.spyOn(repo.operations, "run").mockImplementationOnce((id, kind, steps, hooks) =>
      run(id, kind, steps, {
        ...hooks,
        afterStep: () => writeFileSync(unchanged, patchFrontmatter(readFileSync(unchanged, "utf8"), { order: 12 })),
      }),
    );
    const tasks = [b, a, c].map(({ id, version }) => ({ id, expectedVersion: version }));
    await expect(svc.batch.reorder({ folderId: null, tasks, movedId: a.id })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(svc.read(a.id)).toMatchObject({ order: 5, version: a.version });
    expect(svc.read(b.id)).toMatchObject({ order: 12 });
    expect(repo.operations.list("tasks-mutation-")).toMatchObject([{ state: "rolled_back" }]);
  });

  test("排序回滚待恢复时仅列表沿用原顺序，重建服务后仍保留，恢复结束后解除", async () => {
    const { svc, repo, deps, root } = setup();
    const a = await svc.create(w({ title: "甲", order: 10 }), desktop);
    const b = await svc.create(w({ title: "乙", order: 11 }), desktop);
    const c = await svc.create(w({ title: "丙", order: 30 }), desktop);
    const file = path.join(root, c.path);
    const run = repo.operations.run.bind(repo.operations);
    let published: Buffer | undefined;
    vi.spyOn(repo.operations, "run").mockImplementationOnce((id, kind, steps, hooks) =>
      run(id, kind, steps, {
        ...hooks,
        afterStep(index) {
          if (steps[index]?.path !== c.path) return;
          published = readFileSync(file);
          writeFileSync(file, patchFrontmatter(published.toString("utf8"), { title: "丙的外部编辑" }));
        },
      }),
    );
    const tasks = [a, c, b].map(({ id, version }) => ({ id, expectedVersion: version }));
    await expect(svc.batch.reorder({ folderId: null, tasks, movedId: c.id })).rejects.toMatchObject({
      code: "WRITE_PARTIAL",
      details: { state: "needs_attention" },
    });
    const restarted = new TasksService(deps);
    const rows = () => restarted.list({ folderId: null });
    expect(rows().map(({ id, order }) => [id, order])).toEqual([
      [a.id, 10],
      [b.id, 11],
      [c.id, 30],
    ]);
    expect(rows().at(-1)).toMatchObject({
      title: "丙的外部编辑",
      recoveryProblem: expect.stringContaining("列表沿用原位置"),
    });
    expect(restarted.read(c.id)).toMatchObject({ order: 2048, title: "丙的外部编辑" });
    const [operation] = repo.operations.list("tasks-mutation-");
    expect(operation).toMatchObject({ state: "needs_attention", attention: [c.path] });
    writeFileSync(file, published!);
    expect(repo.operations.rollback(operation!).state).toBe("rolled_back");
    expect(rows().map(({ order, recoveryProblem }) => [order, recoveryProblem])).toEqual([
      [10, undefined],
      [11, undefined],
      [30, undefined],
    ]);
  });

  test("手工排序契约接受超过一千项的完整读集且仍校验任务唯一", () => {
    const tasks = Array.from({ length: 1001 }, (_, index) => ({
      id: `task-${index}`,
      expectedVersion: `version-${index}`,
    }));
    const input = { folderId: null, tasks, movedId: tasks.at(-1)!.id };
    expect(TaskBatchReorderInput.parse(input)).toEqual(input);
    expect(TaskBatchReorderInput.safeParse({ ...input, tasks: [...tasks, tasks[0]] }).success).toBe(false);
  });

  test("跨夹批量移动按提交顺序追加，超过目标夹全部已有任务的最大 order", async () => {
    const { svc } = setup(undefined, { watched: true });
    const { folder } = await svc.folders.create({ parentId: null, name: "目标" });
    const existing = await svc.create(w({ title: "已归档", folderId: folder.id, order: 80 }), desktop);
    await svc.setStatus(existing.id, "completed", existing.version);
    const a = await svc.create(w({ title: "移动一", order: 3 }), desktop);
    const b = await svc.create(w({ title: "移动二", order: 2 }), desktop);
    const tasks = [a, b].map(({ id, version }) => ({ id, expectedVersion: version }));
    await expect(svc.batch.move({ folderId: folder.id, tasks })).resolves.toMatchObject({ changedIds: [a.id, b.id] });
    expect(svc.list({ folderId: folder.id }).map(({ id, order }) => [id, order])).toEqual([
      [existing.id, 80],
      [a.id, 81],
      [b.id, 82],
    ]);
  });

  test("分类系统删除按已移除项清边，确认时沿用同操作且不重复请求回收", async () => {
    const calls: string[] = [];
    const { svc, deps } = setup(undefined, {
      watched: true,
      trash: async (absolute) => {
        calls.push(absolute);
        if (path.basename(absolute).startsWith("Keep")) return false;
        renameSync(absolute, path.join(path.dirname(absolute), `.trash-${randomUUID()}`));
        return true;
      },
    });
    const { folder } = await svc.folders.create({ parentId: null, name: "删除" });
    const gone = await svc.create(w({ title: "Remove", folderId: folder.id }), desktop);
    const keep = await svc.create(w({ title: "Keep", folderId: folder.id }), desktop);
    const outside = await svc.create(w({ prerequisiteIds: [gone.id, keep.id] }), desktop);
    const preview = svc.removal.preview(folder.id);
    expect(preview).toMatchObject({ folderCount: 1, taskCount: 2, crossingEdgeCount: 2 });
    const options = { owner: "desktop" };
    const partial = await svc.removal.folder(
      {
        folderId: folder.id,
        expectedTreeVersion: preview.treeVersion,
        expectedGraphVersion: preview.graphVersion,
        tasks: preview.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
      },
      options,
    );
    const confirmation = partial.items.find(({ id }) => id === keep.id)!.result;
    expect(confirmation.status).toBe("confirm-permanent");
    if (confirmation.status !== "confirm-permanent") throw new Error("需要确认");
    expect(partial).toMatchObject({ state: "partial", foldersRemoved: [] });
    expect(svc.read(keep.id)).toMatchObject({ folderId: folder.id, id: keep.id, version: keep.version });
    expect(svc.read(outside.id).prerequisiteIds).toEqual([keep.id]);
    const restarted = new TasksService(deps);
    const finished = await restarted.removal.resume(
      {
        operationId: partial.operationId,
        confirmations: [{ id: keep.id, confirmation: { token: confirmation.token, revision: confirmation.revision } }],
      },
      options,
    );
    expect(finished).toMatchObject({ state: "complete", foldersRemoved: [folder.id] });
    expect(svc.read(outside.id)).toMatchObject({
      readiness: "ready",
      prerequisiteIds: [],
      inputRevision: outside.inputRevision,
    });
    expect(calls.length).toBe(2);
    expect(await svc.removal.resume({ operationId: partial.operationId }, options)).toEqual(finished);
    expect(calls.length).toBe(2);
    expect(restarted.folders.snapshot()).toMatchObject({ nextColorSlot: 1, ordered: [] });
    const afterDelete = await new TasksService(deps).folders.create({ name: "删除后新建", parentId: null });
    expect(afterDelete.folder.colorSlot).toBe(1);
  });

  test.each([false, true])("恢复分类删除时保留已移出原子树且待确认的任务（在副作用前移出 %s）", async (atCommit) => {
    const trash = vi.fn(async () => false);
    const { svc, deps } = setup(undefined, { trash });
    const { folder: parent } = await svc.folders.create({ parentId: null, name: "待删除分类" });
    const { folder: child, treeVersion } = await svc.folders.create({ parentId: parent.id, name: "子分类" });
    const task = await svc.create(w({ folderId: child.id }), desktop);
    const preview = svc.removal.preview(parent.id);
    const options = { owner: "desktop" };
    const partial = await svc.removal.folder(
      {
        folderId: parent.id,
        expectedTreeVersion: preview.treeVersion,
        expectedGraphVersion: preview.graphVersion,
        tasks: [{ id: task.id, expectedVersion: task.version }],
      },
      options,
    );
    const confirmation = partial.items[0]!.result;
    if (confirmation.status !== "confirm-permanent") throw new Error("需要确认");
    const move = { id: child.id, expectedVersion: child.version, expectedTreeVersion: treeVersion, parentId: null };
    if (atCommit) {
      const remove = deps.deletion.remove.bind(deps.deletion);
      vi.spyOn(deps.deletion, "remove").mockImplementationOnce(async (file, options) => {
        await new TaskFolders(deps.files, deps.now, () => undefined).move(move);
        return remove(file, options);
      });
    } else await svc.folders.move(move);
    const resumed = await svc.removal.resume(
      {
        operationId: partial.operationId,
        confirmations: [{ id: task.id, confirmation: { token: confirmation.token, revision: confirmation.revision } }],
      },
      options,
    );
    expect(resumed).toMatchObject({
      state: "partial",
      foldersRemoved: [],
      items: [{ id: task.id, result: { status: "conflict", reason: expect.stringContaining("重新预览") } }],
    });
    expect(svc.read(task.id)).toMatchObject({ version: task.version, folderId: child.id });
    expect(trash).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["folder", "重新确认"],
    ["folder", "外部编辑"],
    ["folder", "清边后记录写入中断"],
    ["batch", "重新确认"],
    ["batch", "外部编辑"],
    ["batch", "清边后记录写入中断"],
  ])("%s 删除清边后重新取得永久确认（%s）", async (kind, scenario) => {
    const trash = vi.fn(async (file: string) => {
      if (path.basename(file).startsWith("B")) return false;
      renameSync(file, `${file}.trashed`);
      return true;
    });
    const { svc, deps } = setup(undefined, { trash });
    const { folder } = await svc.folders.create({ parentId: null, name: "待删除分类" });
    const a = await svc.create(w({ title: "A", folderId: folder.id }), desktop);
    const b = await svc.create(w({ title: "B", folderId: folder.id, prerequisiteIds: [a.id] }), desktop);
    const preview = svc.removal.preview(folder.id);
    const options = { owner: "desktop" };
    const selection = {
      expectedGraphVersion: preview.graphVersion,
      tasks: [a, b].map(({ id, version }) => ({ id, expectedVersion: version })),
    };
    const remove = () =>
      kind === "folder"
        ? svc.removal.folder({ ...selection, folderId: folder.id, expectedTreeVersion: preview.treeVersion }, options)
        : svc.removal.batch(selection, options);
    let partial;
    if (scenario === "清边后记录写入中断") {
      const write = deps.files.write.bind(deps.files);
      const fault = vi.spyOn(deps.files, "write").mockImplementation((file, bytes, options) => {
        if (file.startsWith(".huhu/tasks/deletions/") && Buffer.from(bytes).includes('"cleanupVersion"'))
          throw new Error("清边记录写入中断");
        return write(file, bytes, options);
      });
      try {
        await expect(remove()).rejects.toThrow("清边记录写入中断");
      } finally {
        fault.mockRestore();
      }
      [partial] = new TasksService(deps).removal.list(options.owner);
      expect(partial?.state).toBe("needs_attention");
    } else partial = await remove();
    if (!partial) throw new Error("需要删除记录");
    expect(partial.items.find(({ id }) => id === a.id)?.result).toMatchObject({
      status: "removed",
      disposition: "trash",
    });
    const old = partial.items.find(({ id }) => id === b.id)!.result;
    if (old.status !== "confirm-permanent") throw new Error("需要确认");
    expect(svc.read(b.id).prerequisiteIds).toEqual([]);
    expect(svc.read(b.id).version).not.toBe(b.version);
    const { operationId } = partial;
    const resume = (service: TasksService, confirmation: { token: string; revision: string }) =>
      service.removal.resume(
        {
          operationId,
          confirmations: [{ id: b.id, confirmation: { token: confirmation.token, revision: confirmation.revision } }],
        },
        options,
      );
    const fresh = (await resume(new TasksService(deps), old)).items.find(({ id }) => id === b.id)!.result;
    expect(fresh).toMatchObject({ status: "confirm-permanent" });
    if (fresh.status !== "confirm-permanent") throw new Error("需要清边后的确认");
    expect(fresh.revision).not.toBe(old.revision);
    expect(fresh.token).not.toBe(old.token);
    if (scenario === "外部编辑") {
      await svc.addComment(b.id, {
        id: "external-edit",
        at: "2026-11-10T12:00:00Z",
        body: "清边后编辑",
        source: "human",
      });
      const version = svc.read(b.id).version;
      expect((await resume(svc, fresh)).items.find(({ id }) => id === b.id)?.result).toMatchObject({
        status: "conflict",
      });
      expect(svc.read(b.id).version).toBe(version);
    } else {
      const restarted = new TasksService({
        ...deps,
        deletion: new SystemDeletion(deps.files, ({ path: relative }) => trash(deps.files.abs(relative))),
      });
      // Restart discards process-local tokens, so the same operation must request a fresh one.
      const renewed = (await resume(restarted, fresh)).items.find(({ id }) => id === b.id)!.result;
      if (renewed.status !== "confirm-permanent") throw new Error("重启后需要重新确认");
      expect(renewed.revision).toBe(fresh.revision);
      const finished = await resume(restarted, renewed);
      expect(finished).toMatchObject({
        operationId,
        state: "complete",
        foldersRemoved: kind === "folder" ? [folder.id] : [],
      });
      expect(finished.items.find(({ id }) => id === b.id)?.result).toMatchObject({
        status: "removed",
        disposition: "deleted",
      });
    }
  });

  test("批量删除保留版本冲突项；未收到系统回执时重启仍冻结并只在核实后清边", async () => {
    const requests: string[] = [];
    const { svc, deps } = setup(undefined, {
      watched: true,
      trash: async (absolute) => {
        requests.push(absolute);
        renameSync(absolute, path.join(path.dirname(absolute), `.trash-${randomUUID()}`));
        throw new Error("系统回执中断");
      },
    });
    const removed = await svc.create(w({ title: "已移走" }), desktop);
    const conflict = await svc.create(w({ title: "另有修改" }), desktop);
    const agent = await svc.create(
      w({
        title: "后续",
        body: "执行",
        type: "agent",
        execution: agentExec,
        prerequisiteIds: [removed.id, conflict.id],
      }),
      desktop,
    );
    const options = { owner: "desktop" };
    const outcome = await svc.removal.batch(
      {
        tasks: [
          { id: removed.id, expectedVersion: removed.version },
          { id: conflict.id, expectedVersion: "stale" },
        ],
      },
      options,
    );
    expect(outcome).toMatchObject({
      state: "needs_attention",
      items: [{ result: { status: "uncertain" } }, { result: { status: "conflict" } }],
    });
    const restarted = new TasksService(deps);
    expect(restarted.read(agent.id)).toMatchObject({
      readiness: "broken",
      recoveryProblem: expect.any(String),
      prerequisiteIds: [removed.id, conflict.id].sort(),
    });
    expect(agentDispatchBlocker(restarted.read(agent.id))).toContain("恢复");
    const verified = await restarted.removal.resume(
      { operationId: outcome.operationId, verifiedRemovedIds: [removed.id] },
      options,
    );
    expect(verified).toMatchObject({
      state: "partial",
      items: [{ result: { status: "removed", disposition: "verified" } }, { result: { status: "conflict" } }],
    });
    expect(restarted.read(agent.id)).toMatchObject({
      readiness: "waiting",
      prerequisiteIds: [conflict.id],
      inputRevision: agent.inputRevision,
    });
    expect(restarted.read(agent.id).recoveryProblem).toBeUndefined();
    expect(requests).toHaveLength(1);
  });

  test("分类删除保留预览后编辑的任务及其前置，新增成员要求重新预览", async () => {
    const trash = vi.fn(async (file: string) => {
      renameSync(file, `${file}.trashed`);
      return true;
    });
    const { svc } = setup(undefined, { trash });
    const { folder } = await svc.folders.create({ parentId: null, name: "删除" });
    const before = await svc.create(w({ title: "前置", folderId: folder.id }), desktop);
    const edited = await svc.create(w({ title: "后续", folderId: folder.id, prerequisiteIds: [before.id] }), desktop);
    const unrelated = await svc.create(w({ title: "可删除", folderId: folder.id }), desktop);
    const preview = svc.removal.preview(folder.id);
    const input = {
      folderId: folder.id,
      expectedTreeVersion: preview.treeVersion,
      expectedGraphVersion: preview.graphVersion,
      tasks: preview.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
    };
    const options = { owner: "desktop" };
    await svc.addComment(edited.id, {
      id: "new-comment",
      at: "2026-11-10T12:00:00Z",
      body: "确认之后编辑",
      source: "human",
    });
    const current = svc.read(edited.id);
    expect(current.version).not.toBe(edited.version);
    const result = await svc.removal.folder(input, options);
    expect(result).toMatchObject({
      state: "partial",
      foldersRemoved: [],
      items: expect.arrayContaining([
        { id: edited.id, result: { status: "conflict", path: edited.path, reason: expect.any(String) } },
        { id: unrelated.id, result: expect.objectContaining({ status: "removed" }) },
      ]),
    });
    expect(svc.read(edited.id)).toMatchObject({ version: current.version, prerequisiteIds: [before.id] });
    expect(svc.read(before.id).version).toBe(before.version);
    expect(trash).toHaveBeenCalledTimes(1);

    const next = svc.removal.preview(folder.id);
    const added = await svc.create(w({ title: "预览后加入", folderId: folder.id }), desktop);
    await expect(
      svc.removal.folder(
        {
          ...input,
          expectedGraphVersion: next.graphVersion,
          tasks: next.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
        },
        options,
      ),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(
      svc.removal.folder(
        {
          ...input,
          expectedGraphVersion: svc.dependencyGraph().graphVersion,
          tasks: next.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
        },
        options,
      ),
    ).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(svc.folders.snapshot().byId.has(folder.id)).toBe(true);
    expect(svc.read(added.id).folderId).toBe(folder.id);
    expect(trash).toHaveBeenCalledTimes(1);
  });

  test.each([false, true])("删除前置时报告只读后续（系统回收期间变为只读 %s）", async (afterRemoval) => {
    let makeReadOnly = () => {};
    const trash = vi.fn(async (file: string) => {
      renameSync(file, `${file}.trashed`);
      makeReadOnly();
      return true;
    });
    const { svc, root, deps } = setup(undefined, { trash });
    const before = await svc.create(w({ title: "前置" }), desktop);
    const after = await svc.create(w({ title: "后续", prerequisiteIds: [before.id] }), desktop);
    const file = path.join(root, after.path);
    const original = readFileSync(file, "utf8");
    makeReadOnly = () => writeFileSync(file, original.replace("schema: 3", "schema: 999"));
    if (!afterRemoval) makeReadOnly();
    const options = { owner: "desktop" };
    const result = await svc.removal.batch({ tasks: [{ id: before.id, expectedVersion: before.version }] }, options);
    if (afterRemoval) {
      expect(trash).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        state: "needs_attention",
        recoveryProblem: expect.stringContaining(after.id),
        items: [{ id: before.id, result: { status: "removed" } }],
      });
      const restarted = new TasksService(deps);
      expect(restarted.removal.list(options.owner)).toEqual([result]);
      expect(restarted.read(after.id).recoveryProblem).toBeDefined();
      writeFileSync(file, original);
      await expect(restarted.removal.resume({ operationId: result.operationId }, options)).resolves.toMatchObject({
        state: "complete",
      });
      expect(restarted.read(after.id).prerequisiteIds).toEqual([]);
      expect(trash).toHaveBeenCalledTimes(1);
    } else {
      expect(result).toMatchObject({
        state: "partial",
        items: [{ id: before.id, result: { status: "conflict", reason: expect.stringContaining(after.id) } }],
      });
      expect(trash).not.toHaveBeenCalled();
      expect(svc.read(before.id).version).toBe(before.version);
      expect(svc.read(after.id)).toMatchObject({ readOnly: true, prerequisiteIds: [before.id] });
    }
  });

  test("单任务系统删除清除指向已移除任务的依赖", async () => {
    const { svc } = setup(undefined, { watched: true });
    const before = await svc.create(w({ title: "前置" }), desktop);
    const after = await svc.create(w({ title: "后续", prerequisiteIds: [before.id] }), desktop);
    await expect(svc.delete(before.id, { owner: "desktop", expectedVersion: before.version })).resolves.toMatchObject({
      status: "removed",
    });
    expect(svc.read(after.id)).toMatchObject({
      readiness: "ready",
      prerequisiteIds: [],
      inputRevision: after.inputRevision,
      inputHash: after.inputHash,
    });
  });

  test("系统删除回执到达时同 ID 在另一处重现，保留依赖并等待核实", async () => {
    const { svc } = setup(undefined, {
      watched: true,
      trash: async (file) => {
        renameSync(file, path.join(path.dirname(file), "returned.md"));
        return true;
      },
    });
    const first = await svc.create(w({ title: "前置" }), desktop);
    const after = await svc.create(w({ title: "后续", prerequisiteIds: [first.id] }), desktop);
    await expect(svc.delete(first.id, { owner: "desktop", expectedVersion: first.version })).rejects.toMatchObject({
      code: "WRITE_PARTIAL",
      details: { outcome: { status: "uncertain" } },
    });
    expect(svc.read(after.id).prerequisiteIds).toEqual([first.id]);
    expect(svc.read(first.id).path).toMatch(/returned\.md$/);
  });

  test("批量写部分发布且回滚需核实时，选中任务恢复冻结并关闭准入", async () => {
    const { svc, deps, repo, root } = setup();
    const a = await svc.create(w({ title: "写入中", type: "agent", body: "执行", execution: agentExec }), desktop);
    const b = await svc.create(w({ title: "尚未写入", type: "agent", body: "执行", execution: agentExec }), desktop);
    const dependent = await svc.create(
      w({ title: "依赖半批写入", type: "agent", body: "执行", execution: agentExec, prerequisiteIds: [a.id] }),
      desktop,
    );
    const extra = await svc.create(
      w({ title: "不受影响", type: "agent", body: "执行", execution: agentExec }),
      desktop,
    );
    const custom = path.join(root, path.dirname(a.path), "custom.md");
    renameSync(path.join(root, a.path), custom);
    const run = repo.operations.run.bind(repo.operations);
    const pause = vi.spyOn(repo.operations, "run").mockImplementationOnce((id, kind, steps, hooks) =>
      run(id, kind, steps, {
        ...hooks,
        afterStep(index) {
          if (index !== 0) return;
          writeFileSync(custom, readFileSync(custom, "utf8").replace("title: 写入中", "title: 外部改动优先保留"));
          throw new Error("模拟部分发布");
        },
      }),
    );
    try {
      await expect(
        svc.batch.setStatus({
          tasks: [
            { id: a.id, expectedVersion: a.version },
            { id: b.id, expectedVersion: b.version },
          ],
          status: "completed",
        }),
      ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "needs_attention" } });
      const restarted = new TasksService(deps);
      expect(restarted.read(a.id)).toMatchObject({
        title: "外部改动优先保留",
        status: "completed",
        recoveryProblem: expect.any(String),
      });
      expect(agentDispatchBlocker(restarted.read(b.id))).toContain("恢复");
      expect(restarted.read(dependent.id).readiness).toBe("broken");
      expect(agentDispatchBlocker(restarted.read(dependent.id))).toBeDefined();
      expect(restarted.read(extra.id).readiness).toBe("ready");
      const [operation] = repo.operations.list("tasks-mutation-");
      expect(operation?.steps.map(({ entityId }) => entityId)).toEqual([a.id, b.id]);
      delete operation!.steps[0]!.entityId;
      writeFileSync(path.join(root, "..", "ops", `${operation!.opId}.json`), JSON.stringify(operation));
      expect(agentDispatchBlocker(restarted.read(extra.id))).toContain("恢复");
    } finally {
      pause.mockRestore();
    }
  });

  test("并发互移至多一项成功，重新读盘仍无环或孤儿", async () => {
    const { svc, root } = setup();
    const { folder: a } = await svc.folders.create({ parentId: null, name: "A" });
    const { folder: b } = await svc.folders.create({ parentId: null, name: "B" });
    const another = new TaskFolders(
      new VaultFiles(root),
      () => new Date(),
      () => undefined,
    );
    const results = await Promise.allSettled([
      svc.folders.move({ id: a.id, expectedVersion: a.version, parentId: b.id }),
      another.move({ id: b.id, expectedVersion: b.version, parentId: a.id }),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const tree = another.snapshot();
    expect(tree.ordered).toHaveLength(2);
    expect(tree.ordered[0]?.parentId).toBeNull();
    expect(tree.ordered[1]?.parentId).toBe(tree.ordered[0]?.id);
    expect(tree.paths.get(tree.ordered[1]!.id)?.path).toHaveLength(2);
  });

  test("拒绝空名、分隔符、重名、移动到后代、无效外观及只读写入", async () => {
    const { svc, root } = setup();
    for (const name of ["  ", "工作/网站", "工作\\网站"]) {
      expect(() => svc.folders.create({ parentId: null, name })).toThrow();
    }
    const { folder: work } = await svc.folders.create({ parentId: null, name: "工作" });
    const { folder: site } = await svc.folders.create({ parentId: work.id, name: "网站" });
    await expect(svc.folders.create({ parentId: null, name: " 工作 " })).rejects.toMatchObject({
      code: "NAME_CONFLICT",
    });
    for (const parentId of [work.id, site.id, "missing"]) {
      await expect(svc.folders.move({ id: work.id, expectedVersion: work.version, parentId })).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
    }
    await expect(svc.folders.create({ parentId: null, name: "未知图标", icon: "invalid" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    const readonly = new TaskFolders(
      new VaultFiles(root, undefined, true),
      () => new Date(),
      () => undefined,
    );
    await expect(readonly.create({ parentId: null, name: "只读" })).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    await expect(
      readonly.update({ id: work.id, expectedVersion: work.version, patch: { name: "只读" } }),
    ).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    await expect(readonly.move({ id: site.id, expectedVersion: site.version, parentId: null })).rejects.toMatchObject({
      code: "READ_ONLY_VAULT",
    });
  });

  test("悬空分类保留任务与问题原因，含旧字段的文件按 schema 问题保留", async () => {
    const { svc, repo, root } = setup();
    const task = await svc.create(w(), desktop);
    const file = path.join(root, task.path);
    const text = readFileSync(file, "utf8");
    const dangling = text.replace("folderId: null", "folderId: missing");
    writeFileSync(file, dangling);
    expect(svc.read(task.id)).toMatchObject({
      folderId: "missing",
      folderPath: [],
      folderProblem: expect.stringContaining("missing"),
    });
    expect(svc.list({ folderId: null, includeDescendants: true })).toMatchObject([
      { id: task.id, folderId: "missing" },
    ]);
    await expect(svc.create(w({ folderId: "missing" }), desktop)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const oldField = text.replace("folderId: null", "project: 工作");
    writeFileSync(file, oldField);
    expect(svc.list()).toEqual([]);
    expect(repo.problemList()).toContainEqual(expect.objectContaining({ path: task.path, code: "INVALID_SCHEMA" }));
    expect(readFileSync(file, "utf8")).toBe(oldField);
  });

  test("ACC-TK-08 外部把 status 改为 completed 后列表反映", async () => {
    const { svc, root } = setup();
    const t = await svc.create(w(), desktop);
    const f = path.join(root, t.path);
    writeFileSync(
      f,
      readFileSync(f, "utf8")
        .replace("status: open", "status: completed")
        .replace("completedAt: null", "completedAt: 2026-11-10T07:15:31Z"),
    );
    expect(svc.list({ status: ["completed"] }).map((x) => x.id)).toEqual([t.id]);
  });

  test.each([1, 2])("旧 schema %s 保持原字节并报文件问题", async (schema) => {
    const { svc, repo, root } = setup();
    const task = await svc.create(w(), desktop);
    const file = path.join(root, task.path);
    const legacy = Buffer.from(
      readFileSync(file, "utf8")
        .replace("schema: 3", `schema: ${schema}`)
        .replace("status: open", "status: not_started"),
    );
    writeFileSync(file, legacy);
    expect(svc.list()).toEqual([]);
    expect(repo.problemList()).toEqual([
      expect.objectContaining({
        path: task.path,
        code: "INVALID_SCHEMA",
        message: expect.stringContaining("schema 3"),
      }),
    ]);
    expect(readFileSync(file)).toEqual(legacy);
  });

  test.each([
    ["completed", "null"],
    ["open", "2026-11-10T07:15:31Z"],
  ])("schema 3 拒绝不一致的完成态 %s 与完成时间 %s", async (status, completedAt) => {
    const { svc, repo, root } = setup();
    const task = await svc.create(w(), desktop);
    const file = path.join(root, task.path);
    writeFileSync(
      file,
      readFileSync(file, "utf8")
        .replace("status: open", `status: ${status}`)
        .replace("completedAt: null", `completedAt: ${completedAt}`),
    );
    expect(svc.list()).toEqual([]);
    expect(repo.problemList()).toEqual([
      expect.objectContaining({
        path: task.path,
        code: "INVALID_SCHEMA",
        message: expect.stringContaining("完成时间"),
      }),
    ]);
  });

  test("复制：新 id、未完成、inputRevision=1；删除进回收站并保留 task-run", async () => {
    const { svc, root } = setup();
    const t = await svc.create(w({ type: "agent", body: "x", execution: agentExec }), desktop);
    const done = await svc.setStatus(t.id, "completed", t.version);
    const dup = await svc.duplicate(done.id, desktop);
    expect(dup).toMatchObject({ status: "open", inputRevision: 1, comments: [] });
    expect(dup.id).not.toBe(t.id);
    mkdirSync(path.join(root, ".huhu/automations/task-runs"), { recursive: true });
    writeFileSync(
      path.join(root, ".huhu/automations/task-runs/r--run-aaa111.md"),
      `---\nhuhu: {kind: task-run, id: run-aaa111, schema: 1}\ntaskId: ${t.id}\nruleId: rule-1\nprocessingKey: k\nattempt: 1\nstate: succeeded\nprovider: codex\nspaceId: space-1\ncwd: /x\nmachineId: m\n---\n`,
    );
    await expect(svc.delete(t.id, { owner: "fixture" })).resolves.toMatchObject({
      status: "removed",
      disposition: "trash",
    });
    expect(() => svc.read(t.id)).toThrow();
    expect(readdirSync(path.join(root, ".huhu/automations/task-runs"))).toHaveLength(1);
    expect(readdirSync(path.dirname(root))).toContain("os-trash.md");
  });
});

describe("监听核盘", () => {
  test.each(["cycle", "move", "yaml", "copy"])("单写发布前邻项变化 %s", async (mode) => {
    const { svc, events, repo, deps } = setup(undefined, { watched: true });
    const a = await svc.create(w(), desktop);
    const b = await svc.create(w({ title: "B" }), desktop);
    const input = { beforeId: a.id, afterId: b.id, expectedGraphVersion: svc.dependencyGraph().graphVersion };
    const file = deps.files.abs(a.path);
    const alt = path.join(path.dirname(file), "copy.md");
    const bBytes = readFileSync(deps.files.abs(b.path));
    const original = readFileSync(file, "utf8");
    const edited =
      mode === "cycle"
        ? patchFrontmatter(original, { prerequisiteIds: [b.id] })
        : mode === "yaml"
          ? "---\na: [\n---\n"
          : original;
    events.length = 0;
    await expect(
      svc.editDependency(input, "add", () => {
        if (mode === "move") renameSync(file, file + ".away");
        else if (mode === "copy") copyFileSync(file, alt);
        else writeFileSync(file, edited);
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(readFileSync(deps.files.abs(b.path))).toEqual(bBytes);
    expect(readFileSync(mode === "move" ? file + ".away" : file, "utf8")).toBe(edited);
    expect(events).toEqual([]);
    expect(svc.dependencyGraph().graphVersion).not.toBe(input.expectedGraphVersion);
    if (mode === "cycle") expect(svc.read(a.id).prerequisiteIds).toEqual([b.id]);
    if (mode === "yaml") expect(repo.problemList()).toMatchObject([{ code: "BAD_YAML" }]);
    if (mode === "copy") expect(repo.problemList()).toHaveLength(2);
  });
  test("旧图不能提前判定无变更，正常加边与移除返回新图", async () => {
    const { svc, deps } = setup(undefined, { watched: true });
    const a = await svc.create(w(), desktop);
    const b = await svc.create(w({ title: "B" }), desktop);
    const edge = { beforeId: a.id, afterId: b.id };
    const edit = () => ({ ...edge, expectedGraphVersion: svc.dependencyGraph().graphVersion });
    const old = edit();
    const target = deps.files.abs(b.path);
    writeFileSync(target, patchFrontmatter(readFileSync(target, "utf8"), { prerequisiteIds: [a.id] }));
    await expect(svc.editDependency(old, "remove")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await svc.editDependency(edit(), "remove")).toMatchObject({ changed: true });
    const saved = await svc.editDependency(edit(), "add");
    expect(saved).toEqual({ changed: true, graphVersion: svc.dependencyGraph().graphVersion });
    expect(await svc.editDependency(edit(), "add")).toEqual({ ...saved, changed: false });
    expect(svc.read(b.id).prerequisiteIds).toEqual([a.id]);
  });
  test("带前置新建在发布前核盘，失败不生成预留任务", async () => {
    const { svc, deps, events } = setup(undefined, { watched: true });
    const a = await svc.create(w(), desktop);
    const input = w({ title: "B", prerequisiteIds: [a.id] });
    const reserved = newId("task");
    const file = deps.files.abs(a.path);
    events.length = 0;
    await expect(svc.create(input, desktop, reserved, () => renameSync(file, file + ".away"))).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(events).toEqual([]);
    expect(readdirSync(path.dirname(file))).toEqual([path.basename(file) + ".away"]);
    renameSync(file + ".away", file);
    await svc.create(input, desktop, reserved);
    expect(svc.read(reserved).prerequisiteIds).toEqual([a.id]);
  });
  test("系统回收后两个自定义文件声明同 ID，原记录逐步核实且仅清对应依赖", async () => {
    const trash = vi.fn(async (file: string) => {
      const dir = path.dirname(file);
      renameSync(file, path.join(dir, "returned1.md"));
      copyFileSync(path.join(dir, "returned1.md"), path.join(dir, "returned2.md"));
      return true;
    });
    const { svc, deps, repo, events } = setup(undefined, { watched: true, trash });
    const a = await svc.create(w(), desktop);
    const other = await svc.create(w({ title: "other" }), desktop);
    const b = await svc.create(
      w({ title: "B", type: "agent", execution: agentExec, body: "执行", prerequisiteIds: [a.id, other.id] }),
      desktop,
    );
    const file = deps.files.abs(b.path);
    const bytes = readFileSync(file);
    const dir = path.dirname(file);
    events.length = 0;
    const options = { owner: "desktop" };
    const deletion = svc.delete(a.id, { ...options, expectedVersion: a.version });
    await expect(deletion).rejects.toMatchObject({
      code: "WRITE_PARTIAL",
      details: { outcome: { status: "uncertain" } },
    });
    expect(existsSync(deps.files.abs(a.path))).toBe(false);
    expect(repo.problemList()).toMatchObject([1, 2].map(() => ({ code: "ID_CONFLICT", entityId: a.id })));
    const restarted = new TasksService(deps);
    const [record] = restarted.removal.list("desktop");
    expect(record?.state).toBe("needs_attention");
    const operationId = record!.operationId;
    await expect(deletion).rejects.toMatchObject({ details: { deletionId: operationId } });
    for (const n of [2, 1]) {
      await expect(
        restarted.removal.resume({ operationId, verifiedRemovedIds: [a.id] }, options),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
      expect(await restarted.removal.resume({ operationId }, options)).toMatchObject({ state: "needs_attention" });
      const current = restarted.read(b.id);
      expect(current).toMatchObject({
        version: b.version,
        prerequisiteIds: b.prerequisiteIds,
        inputHash: b.inputHash,
        inputRevision: b.inputRevision,
      });
      expect(agentDispatchBlocker(current)).toContain("恢复");
      expect(readFileSync(file)).toEqual(bytes);
      expect(events).not.toContainEqual(["entity.changed", expect.objectContaining({ id: a.id, op: "deleted" })]);
      renameSync(path.join(dir, "returned" + n + ".md"), path.join(dir, "returned" + n + ".away"));
    }
    expect(await restarted.removal.resume({ operationId, verifiedRemovedIds: [a.id] }, options)).toMatchObject({
      state: "complete",
    });
    expect(restarted.read(b.id).prerequisiteIds).toEqual([other.id]);
    expect(trash).toHaveBeenCalledTimes(1);
  });
});

test.each(["persist", "publish", "step", "finalize"])("晚到冲突 %s 不清边、不退休，原操作可核实", async (phase) => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    return true;
  });
  const { svc, deps, repo, events } = setup(undefined, { watched: true, trash });
  const a = await svc.createFromRule({
    taskId: newId("task"),
    ruleId: "rule-1",
    occurrenceId: "occ-1",
    title: "前置",
    body: "正文",
    execution: null,
  });
  const b = await svc.create(w({ title: "B", prerequisiteIds: [a.id] }), desktop);
  const file = deps.files.abs(b.path);
  const bytes = readFileSync(file);
  const dir = path.dirname(file);
  const restore = vi.fn(() => {
    for (const n of [1, 2]) copyFileSync(deps.files.abs(a.path) + ".away", path.join(dir, "copy" + n + ".md"));
  });
  const write = deps.files.write.bind(deps.files);
  const writeSpy = vi.spyOn(deps.files, "write").mockImplementation(async (p, data, opts) => {
    const result = await write(p, data, opts);
    if (
      phase === "persist" &&
      p.includes("/deletions/") &&
      Buffer.from(data).toString().includes('"status":"removed"') &&
      !restore.mock.calls.length
    )
      restore();
    return result;
  });
  const run = repo.operations.run.bind(repo.operations);
  const runSpy = vi.spyOn(repo.operations, "run").mockImplementation((id, kind, steps, hooks) =>
    run(id, kind, steps, {
      ...hooks,
      beforePublish(i) {
        if (phase === "publish" && i === 0) restore();
        hooks?.beforePublish?.(i);
      },
      afterStep(i) {
        if (phase === "step" && i === 0) restore();
        hooks?.afterStep?.(i);
      },
      beforeFinalize(creationPeer) {
        if (phase === "finalize") restore();
        hooks?.beforeFinalize?.(creationPeer);
      },
    }),
  );
  const options = { owner: "desktop" };
  events.length = 0;
  const operation = await svc.removal.batch({ tasks: [{ id: a.id, expectedVersion: a.version }] }, options);
  expect(restore).toHaveBeenCalledTimes(1);
  expect(operation).toMatchObject({ state: "needs_attention", items: [{ result: { status: "uncertain" } }] });
  expect(readFileSync(file)).toEqual(bytes);
  expect(svc.read(b.id).prerequisiteIds).toEqual([a.id]);
  expect(events).not.toContainEqual(["entity.changed", expect.objectContaining({ op: "deleted" })]);
  expect(deps.files.exists(".huhu/tasks/retired-templates/" + a.id + ".json")).toBe(false);
  for (const n of [1, 2]) rmSync(path.join(dir, "copy" + n + ".md"));
  writeSpy.mockRestore();
  runSpy.mockRestore();
  const restarted = new TasksService(deps);
  expect(
    await restarted.removal.resume({ operationId: operation.operationId, verifiedRemovedIds: [a.id] }, options),
  ).toMatchObject({ state: "complete" });
  expect(restarted.read(b.id).prerequisiteIds).toEqual([]);
  expect(trash).toHaveBeenCalledTimes(1);
});

test("晚到冲突 预留模板 ID 在授权中被占用，两个自定义文件不能生成第三份", async () => {
  const { svc, deps, events } = setup(undefined, { watched: true });
  const template = {
    taskId: newId("task"),
    ruleId: "rule-1",
    occurrenceId: "occ-1",
    title: "前置",
    body: "正文",
    execution: null,
  };
  const a = await svc.createFromRule(template);
  const file = deps.files.abs(a.path);
  const dir = path.dirname(file);
  renameSync(file, file + ".away");
  events.length = 0;
  await expect(
    svc.createFromRule(template, () => copyFileSync(file + ".away", path.join(dir, "first.md"))),
  ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
  expect(existsSync(file)).toBe(false);
  expect((await svc.createFromRule(template)).id).toBe(a.id);
  copyFileSync(file + ".away", path.join(dir, "second.md"));
  await expect(svc.createFromRule(template)).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
  expect(existsSync(file)).toBe(false);
  expect(events).toEqual([]);
});

test("监听核盘 原路径占用与已确认项混合，仅清已移除项且不重发", async () => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    if (path.basename(file).startsWith("occupied")) writeFileSync(file, "---\na: [\n---\n");
    return true;
  });
  const { svc, deps } = setup(undefined, { watched: true, trash });
  const a = await svc.create(w({ title: "occupied" }), desktop);
  const c = await svc.create(w({ title: "removed" }), desktop);
  const b = await svc.create(w({ title: "B", prerequisiteIds: [a.id, c.id] }), desktop);
  const owner = { owner: "desktop" };
  const result = await svc.removal.batch(
    { tasks: [a, c].map((t) => ({ id: t.id, expectedVersion: t.version })) },
    owner,
  );
  expect(result).toMatchObject({
    state: "needs_attention",
    items: [{ result: { status: "uncertain" } }, { result: { status: "removed" } }],
  });
  expect(svc.read(b.id).prerequisiteIds).toEqual([a.id]);
  const retry = { operationId: result.operationId, verifiedRemovedIds: [a.id] };
  await expect(svc.removal.resume(retry, owner)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  rmSync(deps.files.abs(a.path));
  expect(await svc.removal.resume(retry, owner)).toMatchObject({ state: "complete" });
  expect(svc.read(b.id).prerequisiteIds).toEqual([]);
  expect(trash).toHaveBeenCalledTimes(2);
});
test("监听核盘 删除授权期间同 ID 重现不能调用系统回收", async () => {
  const trash = vi.fn(async () => true);
  const { svc, deps } = setup(undefined, { watched: true, trash });
  const a = await svc.create(w(), desktop);
  const file = deps.files.abs(a.path);
  const remove = deps.deletion.remove.bind(deps.deletion);
  vi.spyOn(deps.deletion, "remove").mockImplementationOnce((p, opts) =>
    remove(p, {
      ...opts,
      beforeCommit() {
        copyFileSync(file, path.join(path.dirname(file), "copy.md"));
        opts.beforeCommit?.();
      },
    }),
  );
  await expect(svc.delete(a.id, { owner: "desktop", expectedVersion: a.version })).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  expect(trash).not.toHaveBeenCalled();
  expect(existsSync(file)).toBe(true);
});

test.each(["same", "edited"])("S6 同批删除的后续在原路径重现时保留原号与全部字节 %s", async (mode) => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    return true;
  });
  const { svc, deps } = setup(undefined, { watched: true, trash });
  const c = await svc.create(w({ title: "前置" }), desktop);
  const b = await svc.create(w({ title: "后续", prerequisiteIds: [c.id] }), desktop);
  const file = deps.files.abs(b.path);
  const before = readFileSync(file);
  const returned = mode === "same" ? before : Buffer.from(patchFrontmatter(before.toString(), { title: "外部恢复" }));
  const restore = vi.fn(() => writeFileSync(file, returned));
  const write = deps.files.write.bind(deps.files);
  const spy = vi.spyOn(deps.files, "write").mockImplementation(async (p, bytes, opts) => {
    const result = await write(p, bytes, opts);
    if (
      p.includes("/deletions/") &&
      !restore.mock.calls.length &&
      Buffer.from(bytes)
        .toString()
        .match(/"status":"removed"/g)?.length === 2
    )
      restore();
    return result;
  });
  const owner = { owner: "desktop" };
  const saved = await svc.removal.batch(
    { tasks: [c, b].map(({ id, version }) => ({ id, expectedVersion: version })) },
    owner,
  );
  spy.mockRestore();
  expect(restore).toHaveBeenCalledOnce();
  const { operationId } = saved;
  const restarted = new TasksService(deps);
  expect(saved).toMatchObject({
    operationId,
    state: "needs_attention",
    items: [
      { id: c.id, result: { status: "removed" } },
      { id: b.id, result: { status: "uncertain" } },
    ],
  });
  expect(readFileSync(file)).toEqual(returned);
  const recordPath = deps.files.abs(".huhu/tasks/deletions/" + operationId + ".json");
  expect(JSON.parse(readFileSync(recordPath, "utf8")).items[0]).toMatchObject({ id: c.id, cleaned: false });
  expect(await restarted.removal.resume({ operationId }, owner)).toMatchObject({
    operationId,
    state: "needs_attention",
  });
  await expect(restarted.removal.resume({ operationId, verifiedRemovedIds: [b.id] }, owner)).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  expect(readFileSync(file)).toEqual(returned);
  renameSync(file, file + ".reviewed");
  expect(await restarted.removal.resume({ operationId, verifiedRemovedIds: [b.id] }, owner)).toMatchObject({
    operationId,
    state: "complete",
  });
  expect(readFileSync(file + ".reviewed")).toEqual(returned);
  expect(trash).toHaveBeenCalledTimes(2);
});

test.each(["normal", "duplicate", "restored", "restored-lost", "late"])(
  "S6 混合清边证明只覆盖实际移除集合 %s",
  async (mode) => {
    const duplicate = mode === "duplicate";
    const trash = vi.fn(async (file: string) => {
      renameSync(file, file + ".away");
      return true;
    });
    const { svc, deps, repo, events } = setup(undefined, { watched: true, trash });
    const create = (name: string) =>
      svc.createFromRule({
        taskId: newId("task"),
        ruleId: "rule-" + name,
        occurrenceId: "occ-" + name,
        title: name,
        body: "正文",
        execution: null,
      });
    const a = await create("A");
    const c = await create("C");
    const b = await svc.create(w({ title: "后续", prerequisiteIds: [a.id, c.id] }), desktop);
    const later = mode === "late" ? await svc.create(w({ title: "新后续" }), desktop) : null;
    const file = deps.files.abs(b.path);
    const extra = path.join(path.dirname(file), "extra-b.md");
    const before = readFileSync(file);
    const copies = [1, 2].map((n) => path.join(path.dirname(file), "again" + n + ".md"));
    const restore = vi.fn(() => {
      if (duplicate) copyFileSync(file, extra);
      for (const dst of copies) copyFileSync(deps.files.abs(a.path) + ".away", dst);
    });
    const retired = (id: string) => deps.files.exists(".huhu/tasks/retired-templates/" + id + ".json");
    const write = deps.files.write.bind(deps.files);
    const writeSpy = vi.spyOn(deps.files, "write").mockImplementation(async (p, data, opts) => {
      const result = await write(p, data, opts);
      if (
        p.includes("/deletions/") &&
        Buffer.from(data)
          .toString()
          .match(/"status":"removed"/g)?.length === 2 &&
        !restore.mock.calls.length
      )
        restore();
      return result;
    });
    const run = repo.operations.run.bind(repo.operations);
    let id = "";
    const runSpy = vi.spyOn(repo.operations, "run").mockImplementation(async (op, kind, steps, hooks) => {
      const proof = await run(op, kind, steps, hooks);
      if (kind === "tasks-delete-edges") {
        id = op;
        throw new Error("lost mixed reply");
      }
      return proof;
    });
    const owner = { owner: "desktop" };
    const request = svc.removal.batch({ tasks: [a, c].map((t) => ({ id: t.id, expectedVersion: t.version })) }, owner);
    if (duplicate) {
      const blocked = await request;
      expect(blocked.state).toBe("needs_attention");
      expect(retired(c.id)).toBe(false);
      expect(readFileSync(file)).toEqual(before);
      expect(readFileSync(extra)).toEqual(before);
      renameSync(extra, extra + ".away");
      await expect(new TasksService(deps).removal.resume({ operationId: blocked.operationId }, owner)).rejects.toThrow(
        "lost mixed reply",
      );
    } else await expect(request).rejects.toThrow("lost mixed reply");
    expect(restore).toHaveBeenCalledTimes(1);
    expect(repo.operations.load(id)).toMatchObject({ state: "committed", retainCommitProof: true });
    const committed = readFileSync(file);
    expect(committed.toString()).toContain(a.id);
    expect(committed.toString()).not.toContain(c.id);
    expect(retired(a.id)).toBe(false);
    expect(retired(c.id)).toBe(true);
    runSpy.mockRestore();
    writeSpy.mockRestore();
    for (const dst of copies) renameSync(dst, dst + ".away");
    const restarted = new TasksService(deps);
    const operationId = restarted.removal.list("desktop")[0]!.operationId;
    events.length = 0;
    expect(await restarted.removal.resume({ operationId }, owner)).toMatchObject({
      state: "needs_attention",
      items: [
        { id: a.id, result: { status: "uncertain" } },
        { id: c.id, result: { status: "removed" } },
      ],
    });
    expect(events).not.toContainEqual(["entity.changed", expect.objectContaining({ id: a.id, op: "deleted" })]);
    expect(repo.operations.load(id)?.retainCommitProof).toBeUndefined();
    expect(readFileSync(file)).toEqual(committed);
    expect(restarted.read(b.id)).toMatchObject({ prerequisiteIds: [a.id], recoveryProblem: expect.any(String) });
    expect(retired(a.id)).toBe(false);
    const restored = patchFrontmatter(before.toString(), { title: "保留同步后标题" });
    if (mode.startsWith("restored")) writeFileSync(file, restored);
    events.length = 0;
    const verify = { operationId, verifiedRemovedIds: [a.id] };
    if (mode === "restored-lost") {
      const fault = vi.spyOn(repo.operations, "run").mockImplementation(async (op, kind, steps, hooks) => {
        const proof = await run(op, kind, steps, hooks);
        if (kind === "tasks-delete-edges") throw new Error("lost residual proof");
        return proof;
      });
      await expect(restarted.removal.resume(verify, owner)).rejects.toThrow("lost residual proof");
      fault.mockRestore();
      expect(repo.operations.load(id)).toMatchObject({ state: "committed", retainCommitProof: true });
      expect(await new TasksService(deps).removal.resume({ operationId }, owner)).toMatchObject({ state: "complete" });
    } else if (later) {
      const path = deps.files.abs(later.path);
      const writeBack = vi.fn(() => {
        writeFileSync(path, patchFrontmatter(readFileSync(path, "utf8"), { prerequisiteIds: [c.id] }));
      });
      const late = vi.spyOn(repo.operations, "run").mockImplementation((op, kind, steps, hooks) =>
        run(op, kind, steps, {
          ...hooks,
          beforeFinalize(creationPeer) {
            if (kind === "tasks-delete-edges") writeBack();
            hooks?.beforeFinalize?.(creationPeer);
          },
        }),
      );
      expect(await restarted.removal.resume(verify, owner)).toMatchObject({ operationId, state: "needs_attention" });
      late.mockRestore();
      expect(writeBack).toHaveBeenCalledOnce();
      expect(await restarted.removal.resume({ operationId }, owner)).toMatchObject({ operationId, state: "complete" });
      expect(restarted.readCurrent(later.id)).toMatchObject({ title: "新后续", prerequisiteIds: [] });
    } else expect(await restarted.removal.resume(verify, owner)).toMatchObject({ state: "complete" });
    expect(events).not.toContainEqual(["entity.changed", expect.objectContaining({ id: c.id, op: "deleted" })]);
    expect(restarted.read(b.id).prerequisiteIds).toEqual([]);
    expect(restarted.read(b.id).recoveryProblem).toBeFalsy();
    expect(readFileSync(file, "utf8")).not.toContain(a.id);
    expect(retired(a.id)).toBe(true);
    if (mode.startsWith("restored")) {
      expect(restarted.readCurrent(b.id)).toMatchObject({ title: "保留同步后标题", prerequisiteIds: [] });
      expect(readFileSync(file, "utf8")).not.toContain(c.id);
      // Querying the completed receipt is not authority to patch future edits.
      writeFileSync(file, restored);
      expect(await restarted.removal.resume({ operationId }, owner)).toMatchObject({ state: "complete" });
      expect(readFileSync(file, "utf8")).toBe(restored);
    }
    expect(trash).toHaveBeenCalledTimes(2);
  },
);

test.each(["commit", "publish", "finalize", "unrelated", "lost", "rollback", "committed"])(
  "S7 分类事务 %s 按删除身份拒绝双副本，允许无关冲突",
  async (phase) => {
    const trash = vi.fn(async (file: string) => {
      renameSync(file, file + ".away");
      return true;
    });
    const { svc, repo, deps, events } = setup(undefined, { watched: true, trash });
    const { folder } = await svc.folders.create({ parentId: null, name: "目标" });
    const a = await svc.create(w({ title: "已回收", folderId: folder.id }), desktop);
    const b = await svc.create(w({ title: "后续", prerequisiteIds: [a.id] }), desktop);
    const other = await svc.create(w({ title: "无关" }), desktop);
    const plan = svc.removal.preview(folder.id);
    const tree = deps.files.abs(TASK_FOLDERS_PATH);
    const original = readFileSync(tree);
    const source = phase === "unrelated" ? deps.files.abs(other.path) : deps.files.abs(a.path) + ".away";
    const copies = [1, 2].map((n) => path.join(path.dirname(source), "late" + n + ".md"));
    const restore = vi.fn(() => {
      for (const dest of copies) copyFileSync(source, dest);
    });
    const run = repo.operations.run.bind(repo.operations);
    const spy = vi.spyOn(repo.operations, "run").mockImplementation((id, kind, steps, hooks) => {
      if (kind !== "tasks-delete-folders") return run(id, kind, steps, hooks);
      if (phase === "committed")
        return run(id, kind, steps, hooks).then(() => {
          throw new Error("lost folder proof");
        });
      return run(id, kind, steps, {
        ...hooks,
        beforeCommit() {
          if (phase === "commit") restore();
          hooks?.beforeCommit?.();
        },
        beforePublish(i) {
          if (phase === "publish" || phase === "unrelated") restore();
          hooks?.beforePublish?.(i);
        },
        beforeFinalize(creationPeer) {
          if (["finalize", "lost", "rollback"].includes(phase)) restore();
          if (phase === "rollback") writeFileSync(tree, Buffer.concat([original, Buffer.from(" ")]));
          hooks?.beforeFinalize?.(creationPeer);
        },
      });
    });
    const owner = { owner: "desktop" };
    events.length = 0;
    const write = deps.files.write.bind(deps.files);
    const fail = vi.spyOn(deps.files, "write").mockImplementation(async (p, data, opts) => {
      if (
        phase === "lost" &&
        p.includes("/deletions/") &&
        Buffer.from(data).toString().includes('"status":"uncertain"')
      )
        throw new Error("lost uncertain");
      return write(p, data, opts);
    });
    const request = svc.removal.folder(
      {
        folderId: folder.id,
        expectedTreeVersion: plan.treeVersion,
        expectedGraphVersion: plan.graphVersion,
        tasks: plan.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
      },
      owner,
    );
    let result;
    const deleted = ["entity.changed", { kind: "task-folder", id: folder.id, op: "deleted" }];
    if (phase === "lost" || phase === "committed") {
      await expect(request).rejects.toThrow(phase === "lost" ? "lost uncertain" : "lost folder proof");
      fail.mockRestore();
      const reloaded = new TasksService(deps);
      const pending = reloaded.removal.list("desktop")[0]!;
      expect(pending).toMatchObject({
        state: "needs_attention",
        foldersRemoved: [],
        items: [{ id: a.id, result: { status: "removed" } }],
      });
      expect(events).not.toContainEqual(deleted);
      expect(reloaded.read(b.id).recoveryProblem).toBeTruthy();
      const after = readFileSync(deps.files.abs(b.path));
      result = await reloaded.removal.resume({ operationId: pending.operationId }, owner);
      expect(result.operationId).toBe(pending.operationId);
      expect(readFileSync(deps.files.abs(b.path))).toEqual(after);
      if (phase === "committed") {
        expect(result).toMatchObject({ state: "complete", foldersRemoved: [folder.id] });
        expect(spy.mock.calls.filter(([, kind]) => kind === "tasks-delete-folders")).toHaveLength(1);
        expect(trash).toHaveBeenCalledOnce();
        spy.mockRestore();
        return;
      }
    } else {
      result = await request;
      fail.mockRestore();
    }
    expect(restore).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    const restarted = new TasksService(deps);
    if (phase === "rollback") {
      expect(restarted.removal.list("desktop")[0]?.state).toBe("needs_attention");
      expect(readFileSync(tree)).toEqual(Buffer.concat([original, Buffer.from(" ")]));
      expect(trash).toHaveBeenCalledOnce();
      expect(events).not.toContainEqual(deleted);
      expect(restarted.read(b.id).recoveryProblem).toBeTruthy();
      return;
    }
    expect(restarted.read(b.id).prerequisiteIds).toEqual([]);
    if (phase === "unrelated") {
      expect(result).toMatchObject({ state: "complete", foldersRemoved: [folder.id] });
      expect(events).toContainEqual(deleted);
    } else {
      expect(result).toMatchObject({
        state: "needs_attention",
        foldersRemoved: [],
        items: [{ id: a.id, result: { status: "uncertain" } }],
      });
      expect(readFileSync(tree)).toEqual(original);
      expect(events).not.toContainEqual(deleted);
      expect(restarted.folders.snapshot().byId.has(folder.id)).toBe(true);
      const operationId = result.operationId;
      expect(restarted.removal.list("desktop")).toMatchObject([{ operationId, state: "needs_attention" }]);
      expect(restarted.read(b.id).recoveryProblem).toBeTruthy();
      await expect(restarted.removal.resume({ operationId, verifiedRemovedIds: [a.id] }, owner)).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
      for (const dest of copies) renameSync(dest, dest + ".away");
      expect(await restarted.removal.resume({ operationId, verifiedRemovedIds: [a.id] }, owner)).toMatchObject({
        state: "complete",
        foldersRemoved: [folder.id],
      });
      expect(events).toContainEqual(deleted);
      expect(restarted.folders.snapshot().byId.has(folder.id)).toBe(false);
    }
    expect(trash).toHaveBeenCalledTimes(1);
  },
);

test.each([false, true])("清边已提交后丢失回执，恢复只消费原证明（同 ID 重现 %s）", async (reappear) => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    return true;
  });
  const { svc, deps, repo } = setup(undefined, { watched: true, trash });
  const a = await svc.create(w(), desktop);
  const b = await svc.create(w({ title: "B", prerequisiteIds: [a.id] }), desktop);
  const owner = { owner: "desktop" };
  const run = repo.operations.run.bind(repo.operations);
  let id = "";
  const spy = vi.spyOn(repo.operations, "run").mockImplementation(async (op, kind, steps, hooks) => {
    const proof = await run(op, kind, steps, hooks);
    if (kind === "tasks-delete-edges") {
      id = op;
      throw new Error("lost reply");
    }
    return proof;
  });
  await expect(svc.removal.batch({ tasks: [{ id: a.id, expectedVersion: a.version }] }, owner)).rejects.toThrow(
    "lost reply",
  );
  expect(repo.operations.load(id)).toMatchObject({ state: "committed", retainCommitProof: true });
  const committed = readFileSync(deps.files.abs(b.path));
  const dir = path.dirname(deps.files.abs(a.path));
  const copies = [1, 2].map((i) => path.join(dir, "again" + i + ".md"));
  if (reappear) for (const file of copies) copyFileSync(deps.files.abs(a.path) + ".away", file);
  const restarted = new TasksService(deps);
  const operationId = restarted.removal.list("desktop")[0]!.operationId;
  const result = await restarted.removal.resume({ operationId }, owner);
  if (reappear) {
    expect(result).toMatchObject({ state: "needs_attention", items: [{ result: { status: "uncertain" } }] });
    for (const file of copies) rmSync(file);
    expect(await restarted.removal.resume({ operationId, verifiedRemovedIds: [a.id] }, owner)).toMatchObject({
      state: "complete",
    });
  } else expect(result.state).toBe("complete");
  expect(repo.operations.load(id)?.retainCommitProof).toBeUndefined();
  expect(spy.mock.calls.filter(([, kind]) => kind === "tasks-delete-edges")).toHaveLength(1);
  expect(readFileSync(deps.files.abs(b.path))).toEqual(committed);
  expect(restarted.read(b.id).prerequisiteIds).toEqual([]);
  expect(trash).toHaveBeenCalledTimes(1);
});

test.each([true, false])("S6 可识别但字段无效的声明不进入写集（直接依赖 %s）", async (related) => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    return true;
  });
  const { svc, deps, repo } = setup(undefined, { watched: true, trash });
  const c = await svc.create(w({ title: "前置" }), desktop);
  const b = await svc.create(w({ title: "同一任务" }), desktop);
  const validPath = deps.files.abs(b.path);
  const valid = readFileSync(validPath, "utf8");
  const invalidPath = path.join(path.dirname(validPath), "schema-invalid.md");
  const invalid = patchFrontmatter(valid, { status: "invalid", prerequisiteIds: related ? [c.id] : [] });
  writeFileSync(invalidPath, invalid);
  const outcome = await svc.removal.batch({ tasks: [{ id: c.id, expectedVersion: c.version }] }, { owner: "desktop" });
  expect(repo.snapshotKind("task", "verify").problems).toEqual([
    expect.objectContaining({ code: "INVALID_SCHEMA", entityId: b.id }),
  ]);
  expect(outcome).toMatchObject({
    state: related ? "partial" : "complete",
    items: [{ id: c.id, result: { status: related ? "conflict" : "removed" } }],
  });
  expect(trash).toHaveBeenCalledTimes(related ? 0 : 1);
  expect(readFileSync(validPath, "utf8")).toBe(valid);
  expect(readFileSync(invalidPath, "utf8")).toBe(invalid);
});

test.each(["preview", "confirm", "publish", "finalize"])("S7 空子树仍核实歧义文件的实际归属 %s", async (phase) => {
  const trash = vi.fn(async () => false);
  const { svc, deps, repo, events } = setup(undefined, { watched: true, trash });
  const { folder } = await svc.folders.create({ parentId: null, name: "目标" });
  const { folder: child } = await svc.folders.create({ parentId: folder.id, name: "子分类" });
  const other = await svc.create(w({ title: "原在外部" }), desktop);
  const file = deps.files.abs(other.path);
  const original = readFileSync(file, "utf8");
  const copy = path.join(path.dirname(file), "new-member.md");
  const member = patchFrontmatter(original, { folderId: child.id });
  const addMember = () => writeFileSync(copy, member);
  const oldTree = readFileSync(deps.files.abs(TASK_FOLDERS_PATH));
  const plan = svc.removal.preview(folder.id);
  expect(plan.taskCount).toBe(0);
  const input = {
    folderId: folder.id,
    expectedTreeVersion: plan.treeVersion,
    expectedGraphVersion: plan.graphVersion,
    tasks: [],
  };
  const owner = { owner: "desktop" };
  events.length = 0;
  if (phase === "preview" || phase === "confirm") {
    addMember();
    if (phase === "preview") expect(() => svc.removal.preview(folder.id)).toThrow();
    else await expect(svc.removal.folder(input, owner)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(svc.removal.list(owner.owner)).toEqual([]);
  } else {
    const run = repo.operations.run.bind(repo.operations);
    const spy = vi.spyOn(repo.operations, "run").mockImplementation((op, kind, steps, hooks) =>
      kind !== "tasks-delete-folders"
        ? run(op, kind, steps, hooks)
        : run(op, kind, steps, {
            ...hooks,
            beforePublish(i) {
              if (phase === "publish") addMember();
              hooks?.beforePublish?.(i);
            },
            beforeFinalize(creationPeer) {
              if (phase === "finalize") addMember();
              hooks?.beforeFinalize?.(creationPeer);
            },
          }),
    );
    const blocked = await svc.removal.folder(input, owner);
    spy.mockRestore();
    expect(blocked).toMatchObject({ state: "needs_attention", foldersRemoved: [] });
    expect(readFileSync(file, "utf8")).toBe(original);
    renameSync(file, file + ".away");
    const restarted = new TasksService(deps);
    expect(await restarted.removal.resume({ operationId: blocked.operationId }, owner)).toMatchObject({
      operationId: blocked.operationId,
      state: "partial",
      foldersRemoved: [],
      folderConflictReason: expect.stringContaining("重新预览"),
    });
    expect(readFileSync(file + ".away", "utf8")).toBe(original);
  }
  expect(readFileSync(copy, "utf8")).toBe(member);
  expect(readFileSync(deps.files.abs(TASK_FOLDERS_PATH))).toEqual(oldTree);
  expect(events).not.toContainEqual([
    "entity.changed",
    expect.objectContaining({ kind: "task-folder", op: "deleted" }),
  ]);
  expect(trash).not.toHaveBeenCalled();
});

test.each(["new-member", "tree-changed"])("S7 已终止分类删除回执只读，后续编辑不属于原操作 %s", async (mode) => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    if (mode === "new-member") {
      writeFileSync(otherPath, patchFrontmatter(otherBytes.toString(), { folderId: folder.id }));
    } else {
      writeFileSync(treePath, Buffer.concat([treeBytes, Buffer.from(" ")]));
    }
    return true;
  });
  const { svc, deps, events, root } = setup(undefined, { watched: true, trash });
  const { folder } = await svc.folders.create({ parentId: null, name: "原分类" });
  const c = await svc.create(w({ title: "已删除", folderId: folder.id }), desktop);
  const b = await svc.create(w({ title: "后续", prerequisiteIds: [c.id] }), desktop);
  const other = await svc.create(w({ title: "其他成员" }), desktop);
  const otherPath = deps.files.abs(other.path);
  const otherBytes = readFileSync(otherPath);
  const treePath = deps.files.abs(TASK_FOLDERS_PATH);
  const treeBytes = readFileSync(treePath);
  const bPath = deps.files.abs(b.path);
  const bBytes = readFileSync(bPath);
  const plan = svc.removal.preview(folder.id);
  const owner = { owner: "desktop" };
  const partial = await svc.removal.folder(
    {
      folderId: folder.id,
      expectedTreeVersion: plan.treeVersion,
      expectedGraphVersion: plan.graphVersion,
      tasks: plan.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
    },
    owner,
  );
  expect(partial).toMatchObject({
    state: "partial",
    folderConflictReason: expect.stringContaining("重新预览"),
    foldersRemoved: [],
    items: [{ id: c.id, result: { status: "removed" } }],
  });
  expect(svc.readCurrent(b.id).prerequisiteIds).toEqual([]);
  // Later ordinary synchronization does not reopen a terminated authorization.
  writeFileSync(treePath, treeBytes);
  writeFileSync(otherPath, otherBytes);
  const newB = patchFrontmatter(bBytes.toString(), { title: "后续同步内容" });
  writeFileSync(bPath, newB);
  const deletionPath = deps.files.abs(".huhu/tasks/deletions/" + partial.operationId + ".json");
  const archivedReceipt = readFileSync(deletionPath);
  const files = new VaultFiles(root);
  const operations = new OperationLog(files, path.join(path.dirname(root), "ops"));
  const repo = new SemanticRepository(files, operations);
  const restarted = new TasksService({
    ...deps,
    files,
    repo,
    deletion: new SystemDeletion(files, ({ path: relative }) => trash(files.abs(relative))),
  });
  const writes = vi.spyOn(files, "write");
  const commits = vi.spyOn(operations, "run");
  const releases = vi.spyOn(operations, "releaseCommitProof");
  const authorize = vi.fn();
  events.length = 0;
  for (let iteration = 0; iteration < 2; iteration++) {
    expect(await restarted.removal.resume({ operationId: partial.operationId }, owner, authorize)).toMatchObject({
      operationId: partial.operationId,
      state: "partial",
      folderConflictReason: partial.folderConflictReason,
      foldersRemoved: [],
      items: partial.items,
    });
  }
  expect(authorize).toHaveBeenCalledWith("folder");
  expect(restarted.removal.list(owner.owner)).toContainEqual(
    expect.objectContaining({ operationId: partial.operationId }),
  );
  expect(readFileSync(bPath, "utf8")).toBe(newB);
  expect(readFileSync(treePath)).toEqual(treeBytes);
  expect(readFileSync(otherPath)).toEqual(otherBytes);
  expect(readFileSync(deletionPath)).toEqual(archivedReceipt);
  expect(writes).not.toHaveBeenCalled();
  expect(commits).not.toHaveBeenCalled();
  expect(releases).not.toHaveBeenCalled();
  expect(events).toEqual([]);
  expect(trash).toHaveBeenCalledOnce();
});

test.each([true, false])("S6 同批版本冲突的后续保持原字节且不阻断普通依赖（仍含边 %s）", async (related) => {
  let changeDependent: () => void = () => undefined;
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    changeDependent();
    return true;
  });
  const { svc, deps, root, events } = setup(undefined, { watched: true, trash });
  const c = await svc.createFromRule({
    taskId: newId("task"),
    ruleId: "rule-c",
    occurrenceId: "occ-c",
    title: "前置",
    body: "",
    execution: null,
  });
  const b = await svc.create(w({ title: "被选择的后续", prerequisiteIds: [c.id] }), desktop);
  const ordinary = await svc.create(w({ title: "普通后续", prerequisiteIds: [c.id] }), desktop);
  const bPath = deps.files.abs(b.path);
  const original = readFileSync(bPath, "utf8");
  const changed = patchFrontmatter(original, { title: "外部新版本", prerequisiteIds: related ? [c.id] : [] });
  changeDependent = () => writeFileSync(bPath, changed);
  const owner = { owner: "desktop" };
  const result = await svc.removal.batch(
    { tasks: [c, b].map(({ id, version }) => ({ id, expectedVersion: version })) },
    owner,
  );
  expect(result).toMatchObject({
    state: related ? "needs_attention" : "partial",
    items: [
      { id: c.id, result: { status: "removed" } },
      { id: b.id, result: { status: "conflict" } },
    ],
  });
  expect(existsSync(deps.files.abs(c.path))).toBe(false);
  expect(readFileSync(bPath, "utf8")).toBe(changed);
  expect(svc.readCurrent(ordinary.id).prerequisiteIds).toEqual([]);
  expect(events).toContainEqual(["entity.changed", expect.objectContaining({ id: ordinary.id, op: "updated" })]);
  const retired = (id: string) => deps.files.exists(".huhu/tasks/retired-templates/" + id + ".json");
  expect(retired(c.id)).toBe(true);
  expect(retired(b.id)).toBe(false);
  const files = new VaultFiles(root);
  const operations = new OperationLog(files, path.join(path.dirname(root), "ops"));
  const repo = new SemanticRepository(files, operations);
  const restarted = new TasksService({
    ...deps,
    files,
    repo,
    deletion: new SystemDeletion(files, ({ path: relative }) => trash(files.abs(relative))),
  });
  const receipt = await restarted.removal.resume({ operationId: result.operationId }, owner);
  expect(receipt).toMatchObject({ operationId: result.operationId, state: result.state, items: result.items });
  expect(readFileSync(bPath, "utf8")).toBe(changed);
  expect(restarted.readCurrent(ordinary.id).prerequisiteIds).toEqual([]);
  expect(trash).toHaveBeenCalledOnce();
});

test.each(["snapshot", "declaration", "missing"])("分类删除预览的普通文件读取错误不返回底层详情 %s", async (mode) => {
  const { svc, deps, repo } = setup();
  const { folder } = await svc.folders.create({ parentId: null, name: "目标" });
  const item = await svc.create(w({ title: "工作项", folderId: folder.id }), desktop);
  const absolute = deps.files.abs(item.path);
  const other = path.join(path.dirname(absolute), "duplicate.md");
  copyFileSync(absolute, other);
  const snapshot = svc.dependencies.snapshotForWrite();
  const failure = new Error("EIO synthetic read error with private fixture path /example/private/task-title.md");
  const read = deps.files.read.bind(deps.files);
  const spy =
    mode === "snapshot"
      ? vi.spyOn(repo, "snapshotKind").mockImplementationOnce(() => {
          throw failure;
        })
      : vi.spyOn(deps.files, "read").mockImplementation((relative) => {
          if (relative.endsWith("duplicate.md") || relative === item.path) {
            if (mode === "missing") return null;
            throw failure;
          }
          return read(relative);
        });
  try {
    if (mode === "snapshot") svc.removal.preview(folder.id);
    else svc.removal.preview(folder.id, svc.folders.snapshot(), snapshot);
    throw new Error("预览不应成功");
  } catch (error) {
    expect(error).toMatchObject({
      code: mode === "missing" ? "VERSION_CONFLICT" : "WRITE_PARTIAL",
      message: "无法核实分类删除范围，请检查任务文件后重新预览",
    });
    expect(error).not.toHaveProperty("details", expect.anything());
    expect(String(error)).not.toContain("task-title.md");
  } finally {
    spy.mockRestore();
  }
});

test.each(["attempt", "cleanup"])("S6 诊断文件普通 I/O 失败只保存通用恢复信息 %s", async (phase) => {
  let armed = phase === "attempt";
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    armed = true;
    return true;
  });
  const { svc, deps, repo } = setup(undefined, { watched: true, trash });
  const c = await svc.create(w({ title: "待删除任务" }), desktop);
  const other = await svc.create(w({ title: "普通外部任务" }), desktop);
  const original = deps.files.abs(other.path);
  const duplicate = path.join(path.dirname(original), "ordinary-copy.md");
  copyFileSync(original, duplicate);
  const bytes = readFileSync(duplicate);
  const scan = repo.snapshotKind.bind(repo);
  let evidenceRead = false;
  const scanSpy = vi.spyOn(repo, "snapshotKind").mockImplementation((kind, mode) => {
    evidenceRead = false;
    const snapshot = scan(kind, mode);
    evidenceRead =
      armed && kind === "task" && mode === "verify" && snapshot.problems.some((p) => p.code === "ID_CONFLICT");
    return snapshot;
  });
  const failure = new Error("EIO ordinary fixture /example/private/task-title.md");
  const read = deps.files.read.bind(deps.files);
  const injected = vi.fn();
  const readSpy = vi.spyOn(deps.files, "read").mockImplementation((relative) => {
    if (evidenceRead && relative.endsWith("ordinary-copy.md")) {
      evidenceRead = false;
      injected();
      throw failure;
    }
    return read(relative);
  });
  const request = { tasks: [{ id: c.id, expectedVersion: c.version }] };
  const owner = { owner: "desktop" };
  const outcome = await svc.removal.batch(request, owner);
  readSpy.mockRestore();
  scanSpy.mockRestore();
  expect(injected).toHaveBeenCalledOnce();
  if (phase === "attempt") {
    expect(outcome).toMatchObject({
      state: "partial",
      items: [{ id: c.id, result: { status: "conflict", reason: "无法核实任务文件，请检查后重试" } }],
    });
    expect(trash).not.toHaveBeenCalled();
    expect(existsSync(deps.files.abs(c.path))).toBe(true);
  } else {
    expect(outcome).toMatchObject({
      state: "needs_attention",
      items: [{ id: c.id, result: { status: "removed" } }],
      recoveryProblem: "无法核实任务文件，请检查后重试",
    });
    expect(trash).toHaveBeenCalledOnce();
    expect(existsSync(deps.files.abs(c.path))).toBe(false);
  }
  const receipt = readFileSync(deps.files.abs(".huhu/tasks/deletions/" + outcome.operationId + ".json"), "utf8");
  expect(receipt).not.toContain("task-title.md");
  expect(receipt).not.toContain("EIO");
  expect(JSON.stringify(outcome)).not.toContain("task-title.md");
  expect(readFileSync(original)).toEqual(bytes);
  expect(readFileSync(duplicate)).toEqual(bytes);
});

// Use the same context-to-deletion options adapter as the task capabilities.
const deletionContext = (signal: AbortSignal) =>
  systemDeletionOptions({ signal, caller: "desktop", requestId: randomUUID() }, "tasks.delete", {});

test.each([
  ["pending", "ordinary-error"],
  ["pending", "abort-error"],
  ["attempting", "ordinary-error"],
  ["attempting", "abort-error"],
  ["unknown-system-result", "ordinary-error"],
  ["unknown-system-result", "abort-error"],
  ["known-system-result", "ordinary-error"],
  ["known-system-result", "abort-error"],
] as const)("S6 原信号取消后保留同一删除意图和系统回执 %s %s", async (stage, kind) => {
  const controller = new AbortController();
  // Dispatcher timeouts use an actual ordinary Error reason, not Error.name.
  const reason =
    kind === "ordinary-error" ? new Error("synthetic timeout") : new DOMException("synthetic", "AbortError");
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    if (stage === "unknown-system-result" || stage === "known-system-result") controller.abort(reason);
    if (stage === "unknown-system-result") throw reason;
    return true;
  });
  const { svc, deps, root } = setup(undefined, { watched: true, trash });
  const task = await svc.create(w({ title: "原操作任务" }), desktop);
  const file = deps.files.abs(task.path);
  const original = readFileSync(file);
  const options = deletionContext(controller.signal);
  const write = deps.files.write.bind(deps.files);
  const writeSpy = vi.spyOn(deps.files, "write").mockImplementation(async (relative, bytes, opts) => {
    const saved = await write(relative, bytes, opts);
    if (
      !controller.signal.aborted &&
      (stage === "pending" || stage === "attempting") &&
      relative.includes("/deletions/") &&
      JSON.parse(Buffer.from(bytes).toString()).items[0]?.phase === stage
    ) {
      controller.abort(reason);
    }
    return saved;
  });
  try {
    await expect(svc.removal.batch({ tasks: [{ id: task.id, expectedVersion: task.version }] }, options)).rejects.toBe(
      reason,
    );
  } finally {
    writeSpy.mockRestore();
  }
  const receipts = svc.removal.list(options.owner);
  expect(receipts).toHaveLength(1);
  const receipt = receipts[0]!;
  const recordPath = deps.files.abs(".huhu/tasks/deletions/" + receipt.operationId + ".json");
  const originalRecord = JSON.parse(readFileSync(recordPath, "utf8"));
  expect(originalRecord.id).toBe(receipt.operationId);
  expect(originalRecord.items).toHaveLength(1);
  expect(originalRecord.items[0]).toMatchObject({ id: task.id, expectedVersion: task.version, path: task.path });
  const moved = stage === "unknown-system-result" || stage === "known-system-result";
  expect(trash).toHaveBeenCalledTimes(moved ? 1 : 0);
  expect(readFileSync(moved ? file + ".away" : file)).toEqual(original);
  if (stage === "pending") {
    expect(originalRecord.items[0]).toMatchObject({ phase: "pending", cleaned: false });
    expect(receipt).toMatchObject({ state: "partial", items: [{ id: task.id, result: { status: "pending" } }] });
  } else if (stage === "known-system-result") {
    expect(originalRecord.items[0]).toMatchObject({
      phase: "resolved",
      cleaned: false,
      result: { status: "removed", disposition: "trash" },
    });
    expect(receipt.state).toBe("needs_attention");
  } else {
    expect(originalRecord.items[0]).toMatchObject({ phase: "attempting", cleaned: false });
    expect(receipt).toMatchObject({
      state: "needs_attention",
      items: [{ id: task.id, result: { status: "uncertain" } }],
    });
  }

  // Re-open the same physical fixture and operation log, under the same
  // subject/capability but a fresh command signal. Never start a new deletion.
  const files = new VaultFiles(root);
  const operations = new OperationLog(files, path.join(path.dirname(root), "ops"));
  const restarted = new TasksService({
    ...deps,
    files,
    repo: new SemanticRepository(files, operations),
    deletion: new SystemDeletion(files, ({ path: relative }) => trash(files.abs(relative))),
  });
  const resumeOptions = deletionContext(new AbortController().signal);
  expect(resumeOptions.owner).toBe(options.owner);
  if (stage === "unknown-system-result") {
    expect(await restarted.removal.resume({ operationId: receipt.operationId }, resumeOptions)).toMatchObject({
      operationId: receipt.operationId,
      state: "needs_attention",
    });
    expect(trash).toHaveBeenCalledOnce();
  }
  const done = await restarted.removal.resume(
    {
      operationId: receipt.operationId,
      ...(stage === "unknown-system-result" && { verifiedRemovedIds: [task.id] }),
    },
    resumeOptions,
  );
  expect(done).toMatchObject({
    operationId: receipt.operationId,
    state: "complete",
    items: [
      {
        id: task.id,
        result: { status: "removed", disposition: stage === "unknown-system-result" ? "verified" : "trash" },
      },
    ],
  });
  expect(restarted.removal.list(options.owner)).toHaveLength(1);
  expect(trash).toHaveBeenCalledOnce();
  expect(readFileSync(file + ".away")).toEqual(original);
  expect(existsSync(file)).toBe(false);
});

test("分类预览的错误名称本身不是取消依据，已取消则保留信号的真实原因", async () => {
  const { svc, repo } = setup();
  const { folder } = await svc.folders.create({ parentId: null, name: "合成分类" });
  const active = new AbortController();
  const unrelated = new Error("ordinary fixture");
  unrelated.name = "AbortError";
  const probe = vi.spyOn(repo, "snapshotKind").mockImplementationOnce(() => {
    throw unrelated;
  });
  try {
    expect(() => svc.removal.preview(folder.id, undefined, undefined, active.signal)).toThrow("无法核实分类删除范围");
  } finally {
    probe.mockRestore();
  }
  const cancelled = new AbortController();
  const reason = new Error("synthetic ordinary cancellation");
  cancelled.abort(reason);
  try {
    svc.removal.preview(folder.id, undefined, undefined, cancelled.signal);
    throw new Error("expected cancellation");
  } catch (error) {
    expect(error).toBe(reason);
  }
});

test.each(["future", "invalid", "broken", "other"])("核实删除时区分同 ID 证据与无关冲突 %s", async (mode) => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    const source = readFileSync(file + ".away", "utf8");
    const dir = path.dirname(file);
    if (mode === "broken") writeFileSync(path.join(dir, "bad--" + a.id + ".md"), "---\nbroken: [\n---\n");
    if (mode === "future") writeFileSync(path.join(dir, "other.md"), source.replace(/schema: \d+/, "schema: 999"));
    if (mode === "invalid")
      writeFileSync(path.join(dir, "other.md"), source.replace("status: open", "status: invalid"));
    if (mode === "other") copyFileSync(deps.files.abs(other.path), path.join(dir, "copy.md"));
    return true;
  });
  const { svc, deps, repo } = setup(undefined, { watched: true, trash });
  const a = await svc.create(w(), desktop);
  const other = await svc.create(w({ title: "other" }), desktop);
  const result = await svc.removal.batch({ tasks: [{ id: a.id, expectedVersion: a.version }] }, { owner: "desktop" });
  if (mode === "future") expect(repo.read("task", a.id).readOnly).toBe(true);
  else if (mode === "invalid") expect(repo.problemList()).toMatchObject([{ code: "INVALID_SCHEMA", entityId: a.id }]);
  else if (mode === "broken") expect(repo.problemList()).toMatchObject([{ code: "BAD_YAML" }]);
  else expect(repo.problemList()).toMatchObject([1, 2].map(() => ({ code: "ID_CONFLICT", entityId: other.id })));
  expect(result.state).toBe(mode === "other" ? "complete" : "needs_attention");
  expect(trash).toHaveBeenCalledTimes(1);
});

describe("S5 完成确认与空操作按当前任务图判断", () => {
  test.each(["single", "batch", "single-hook", "batch-hook", "batch-publish"])(
    "%s 拒绝未披露的前置重开",
    async (mode) => {
      const { svc, deps, events } = setup(undefined, { watched: true });
      const a = await svc.create(w({ title: "外部前置" }), desktop);
      await svc.setStatus(a.id, "completed", a.version);
      const pending = await svc.create(w({ title: "另一个待办" }), desktop);
      const first = await svc.create(w({ title: "已披露", prerequisiteIds: [pending.id] }), desktop);
      const b = await svc.create(w({ title: "未披露", prerequisiteIds: [a.id] }), desktop);
      expect(svc.read(b.id).readiness).toBe("ready");
      const file = deps.files.abs(a.path);
      const rewrite = () =>
        writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { status: "open", completedAt: null }));
      const bytes = () => [first, b].map((t) => readFileSync(deps.files.abs(t.path)));
      const original = bytes();
      events.length = 0;
      let count = 0;
      const hook = () => {
        if (++count === (mode === "batch-publish" ? 3 : 1)) rewrite();
      };
      const late = mode.includes("-");
      if (!late) rewrite();
      const operation = mode.startsWith("single")
        ? svc.setStatus(b.id, "completed", b.version, undefined, late ? hook : undefined)
        : svc.batch.setStatus(
            {
              tasks: [first, b].map((t) => ({ id: t.id, expectedVersion: t.version })),
              status: "completed",
              expectedGraphVersion: b.graphVersion,
              confirmedEarlyTasks: [{ id: first.id, reasons: first.waitingReasons }],
            },
            late ? hook : undefined,
          );
      await expect(operation).rejects.toMatchObject({ details: { reason: "early_completion_required" } });
      expect(bytes()).toEqual(original);
      expect(events).toEqual([]);
      expect(svc.dependencies.snapshotForWrite().graphVersion).toBe(b.graphVersion);
      expect(svc.read(b.id).waitingReasons).toEqual([expect.stringContaining(a.id)]);
    },
  );
  test("单项提前完成确认不覆盖授权后新增的等待身份", async () => {
    const { svc, deps, events } = setup(undefined, { watched: true });
    const a = await svc.create(w({ title: "初始等待" }), desktop);
    const c = await svc.create(w({ title: "新等待" }), desktop);
    await svc.setStatus(c.id, "completed", c.version);
    const b = await svc.create(w({ title: "下游", prerequisiteIds: [a.id, c.id] }), desktop);
    const file = deps.files.abs(c.path);
    const original = readFileSync(deps.files.abs(b.path));
    events.length = 0;
    await expect(
      svc.setStatus(b.id, "completed", b.version, b.waitingReasons, () => {
        writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { status: "open", completedAt: null }));
      }),
    ).rejects.toMatchObject({
      details: {
        reason: "early_completion_required",
        reasons: expect.arrayContaining([expect.stringContaining(c.id)]),
      },
    });
    expect(readFileSync(deps.files.abs(b.path))).toEqual(original);
    expect(events).toEqual([]);
    expect((await svc.setStatus(b.id, "completed", b.version, svc.readCurrent(b.id).waitingReasons)).status).toBe(
      "completed",
    );
  });
  test("监听未交付时旧边不能冒充串联空操作", async () => {
    const { svc, deps, events } = setup(undefined, { watched: true });
    const a = await svc.create(w(), desktop);
    const b = await svc.create(w({ title: "下游", prerequisiteIds: [a.id] }), desktop);
    const old = svc.dependencyGraph();
    const file = deps.files.abs(b.path);
    const edited = patchFrontmatter(readFileSync(file, "utf8"), { prerequisiteIds: [] });
    writeFileSync(file, edited);
    events.length = 0;
    await expect(
      svc.batch.chain({
        tasks: [a, b].map((t) => ({ id: t.id, expectedVersion: t.version })),
        expectedGraphVersion: old.graphVersion,
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(readFileSync(file, "utf8")).toBe(edited);
    expect(events).toEqual([]);
  });
});

test.each(["reopen", "swap", "rename", "less", "cleared"])(
  "S5 收到单项请求前等待集合改变，拒绝旧披露 %s",
  async (mode) => {
    const { svc, deps, events } = setup(undefined, { watched: true });
    const a = await svc.create(w({ title: "同名" }), desktop);
    const c = await svc.create(w({ title: "同名" }), desktop);
    const done = mode === "less" ? c : await svc.setStatus(c.id, "completed", c.version);
    const b = await svc.create(w({ title: "待提前完成", prerequisiteIds: [a.id, c.id] }), desktop);
    const original = readFileSync(deps.files.abs(b.path));
    const prior = [...b.waitingReasons];
    if (mode === "reopen" || mode === "swap") await svc.setStatus(c.id, "open", done.version);
    if (["swap", "less", "cleared"].includes(mode)) await svc.setStatus(a.id, "completed", a.version);
    if (mode === "rename") {
      const path = deps.files.abs(a.path);
      writeFileSync(path, patchFrontmatter(readFileSync(path, "utf8"), { title: "改名" }));
    }
    const latest = svc.readCurrent(b.id);
    expect(latest.version).toBe(b.version);
    expect(latest.waitingReasons).not.toEqual(prior);
    events.length = 0;
    await expect(svc.setStatus(b.id, "completed", b.version, prior)).rejects.toMatchObject({
      details: { reason: "early_completion_required", reasons: latest.waitingReasons },
    });
    expect(readFileSync(deps.files.abs(b.path))).toEqual(original);
    expect(events).toEqual([]);
    const result = await svc.setStatus(
      b.id,
      "completed",
      b.version,
      latest.waitingReasons.length ? latest.waitingReasons.toReversed() : undefined,
    );
    expect(result.status).toBe("completed");
    expect(result.comments.filter((c) => c.event === "close")).toHaveLength(1);
    expect((await svc.setStatus(b.id, "open", result.version)).status).toBe("open");
  },
);

test.each([
  "initial",
  "before",
  "zero",
  "template",
  "commit",
  "publish",
  "finalize",
  "lost",
  "residual",
  "unrelated",
  "initial-unrelated",
])("S6 后续身份与原字节 %s", async (phase) => {
  const trash = vi.fn(async (file: string) => {
    renameSync(file, file + ".away");
    return true;
  });
  const { svc, deps, repo, events } = setup(undefined, { watched: true, trash });
  const template = ["template", "publish", "lost", "residual"].includes(phase);
  const c = template
    ? await svc.createFromRule({
        taskId: newId("task"),
        ruleId: "rule-c",
        occurrenceId: "occ-c",
        title: "前置",
        body: "原文",
        execution: null,
      })
    : await svc.create(w({ title: "前置" }), desktop);
  const b = await svc.create(w({ title: "后续", prerequisiteIds: [c.id] }), desktop);
  const other = await svc.create(w({ title: "无关" }), desktop);
  const file = deps.files.abs(b.path);
  const original = readFileSync(file);
  const copy = path.join(path.dirname(file), "dup-late.md");
  const retired = () => deps.files.exists(".huhu/tasks/retired-templates/" + c.id + ".json");
  const duplicate = vi.fn(() => copyFileSync(phase.endsWith("unrelated") ? deps.files.abs(other.path) : file, copy));
  const write = deps.files.write.bind(deps.files);
  const writer = vi.spyOn(deps.files, "write").mockImplementation(async (p, data, opts) => {
    const result = await write(p, data, opts);
    if (p.includes("/deletions/") && !duplicate.mock.calls.length) {
      if (
        phase === "before" ||
        (["zero", "template", "unrelated"].includes(phase) &&
          Buffer.from(data).toString().includes('"status":"removed"'))
      )
        duplicate();
    }
    return result;
  });
  const run = repo.operations.run.bind(repo.operations);
  let proofId = "";
  const runner = vi.spyOn(repo.operations, "run").mockImplementation(async (id, kind, steps, hooks) => {
    if (kind !== "tasks-delete-edges") return run(id, kind, steps, hooks);
    proofId = id;
    const result = await run(id, kind, steps, {
      ...hooks,
      beforeCommit() {
        if (phase === "commit") duplicate();
        hooks?.beforeCommit?.();
      },
      beforePublish(i) {
        if (phase === "publish" && i === 1) duplicate();
        hooks?.beforePublish?.(i);
      },
      beforeFinalize(creationPeer) {
        if (phase === "finalize") duplicate();
        hooks?.beforeFinalize?.(creationPeer);
      },
    });
    if (["lost", "residual"].includes(phase)) throw new Error("lost edge reply");
    return result;
  });
  const owner = { owner: "desktop" };
  events.length = 0;
  if (phase.startsWith("initial")) duplicate();
  const request = svc.removal.batch({ tasks: [{ id: c.id, expectedVersion: c.version }] }, owner);
  if (["lost", "residual"].includes(phase)) {
    await expect(request).rejects.toThrow("lost edge reply");
    expect(repo.operations.load(proofId)).toMatchObject({ state: "committed", retainCommitProof: true });
    expect(readFileSync(file, "utf8")).not.toContain(c.id);
    expect(retired()).toBe(true);
    if (phase === "lost") duplicate();
    else writeFileSync(file, patchFrontmatter(original.toString(), { title: "保留外部修改" }));
  } else await request;
  const restarted = new TasksService(deps);
  writer.mockRestore();
  runner.mockRestore();
  const { operationId } = restarted.removal.list("desktop")[0]!;
  if (phase === "initial" || phase === "before") {
    expect(trash).not.toHaveBeenCalled();
    expect(readFileSync(file)).toEqual(original);
    expect(readFileSync(copy)).toEqual(original);
    expect(restarted.removal.list("desktop")[0]?.items[0]?.result.status).toBe("conflict");
    return;
  }
  if (!phase.endsWith("unrelated") && phase !== "residual") {
    expect(duplicate).toHaveBeenCalledOnce();
    const bytes = readFileSync(copy);
    const result =
      phase === "lost" ? await restarted.removal.resume({ operationId }, owner) : restarted.removal.list("desktop")[0];
    expect(result).toMatchObject({ operationId, state: "needs_attention" });
    expect(events).not.toContainEqual(["entity.changed", expect.objectContaining({ id: c.id, op: "deleted" })]);
    expect(readFileSync(copy)).toEqual(bytes);
    if (phase !== "lost") {
      expect(readFileSync(file)).toEqual(original);
      expect(retired()).toBe(false);
    }
    renameSync(copy, copy + ".away");
    expect(restarted.readCurrent(b.id).recoveryProblem).toBeTruthy();
  }
  if (phase.endsWith("unrelated")) expect(restarted.removal.list("desktop")[0]?.state).toBe("complete");
  else expect(await restarted.removal.resume({ operationId }, owner)).toMatchObject({ operationId, state: "complete" });
  expect(readFileSync(file, "utf8")).not.toContain(c.id);
  if (phase === "residual") expect(readFileSync(file, "utf8")).toContain("保留外部修改");
  expect(restarted.readCurrent(b.id).prerequisiteIds).toEqual([]);
  expect(restarted.readCurrent(b.id).recoveryProblem).toBeFalsy();
  expect(retired()).toBe(template);
  expect(trash).toHaveBeenCalledOnce();
});

test("A12 detail read model reuses only a current watched generation; date, DTO copies and real changes remain independent", async () => {
  const { svc, repo, deps, setNow } = setup("2026-11-10T12:00:00Z", { watched: true });
  const first = await svc.create(w({ title: "前置", due: "2026-11-11", tags: ["原标签"] }), desktop);
  const next = await svc.create(w({ title: "后续", prerequisiteIds: [first.id] }), desktop);
  const calls = vi.spyOn(repo, "snapshotKind");
  const one = svc.read(first.id);
  expect(one.nextGroup).toBe("week");
  expect(svc.read(next.id).waitingReasons).toEqual([expect.stringContaining("前置")]);
  expect(calls).not.toHaveBeenCalled();
  one.tags.push("不能污染其它读取");
  one.dependentIds.length = 0;
  expect(svc.read(first.id)).toMatchObject({ tags: ["原标签"], dependentIds: [next.id] });
  setNow("2026-11-11T00:01:00Z");
  expect(svc.read(first.id).nextGroup).toBe("today");
  expect(calls).not.toHaveBeenCalled();
  const file = deps.files.abs(first.path);
  writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { title: "外部更新" }));
  repo.invalidatePaths([first.path]);
  expect(svc.read(next.id).waitingReasons).toEqual([expect.stringContaining("外部更新")]);
  expect(calls).not.toHaveBeenCalled();
  const original = readFileSync(file, "utf8");
  writeFileSync(file, patchFrontmatter(original, { title: "核盘不等监听" }));
  expect(svc.readCurrent(first.id).title).toBe("核盘不等监听");
  expect(calls).toHaveBeenCalledWith("task", "verify");
  calls.mockClear();
  expect(svc.read(first.id).title).toBe("核盘不等监听");
  repo.onWatchDegraded();
  writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { title: "降级以后外改" }));
  expect(svc.read(first.id).title).toBe("降级以后外改");
  expect(calls).not.toHaveBeenCalled();
});

test("A12 warm detail cannot reuse recovery decisions after an ordinary corrupted local receipt appears or is removed", async () => {
  const { svc, repo, deps } = setup(undefined, { watched: true });
  const task = await svc.create(w(), desktop);
  const calls = vi.spyOn(repo, "snapshotKind");
  expect(svc.read(task.id).recoveryProblem).toBeUndefined();
  const directory = deps.files.abs(".huhu/tasks/deletions");
  mkdirSync(directory, { recursive: true });
  const receipt = path.join(directory, randomUUID() + ".json");
  writeFileSync(receipt, "incomplete ordinary receipt");
  expect(svc.read(task.id).recoveryProblem).toBeTruthy();
  expect(calls).not.toHaveBeenCalled();
  rmSync(receipt);
  expect(svc.read(task.id).recoveryProblem).toBeUndefined();
  expect(calls).not.toHaveBeenCalled();
});

test("A12 opaque read generation is retained only for the same watched snapshot and never across verified or degraded reads", async () => {
  const { svc, repo, deps } = setup(undefined, { watched: true });
  const first = await svc.create(w({ title: "原任务" }), desktop);
  repo.invalidatePaths([first.path]);
  const initial = repo.snapshotKindIfChanged("task");
  expect(initial.snapshot?.entities.map(({ id }) => id)).toContain(first.id);
  expect(repo.snapshotKindIfChanged("task", initial.generation)).toEqual({
    generation: initial.generation,
    snapshot: undefined,
  });
  const file = deps.files.abs(first.path);
  writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { title: "真实外改" }));
  expect(svc.readCurrent(first.id).title).toBe("真实外改");
  const next = repo.snapshotKindIfChanged("task", initial.generation);
  expect(next.generation).not.toBe(initial.generation);
  expect(next.snapshot?.entities.find(({ id }) => id === first.id)).toBeDefined();
  repo.onWatchDegraded();
  const degraded = repo.snapshotKindIfChanged("task", next.generation);
  expect(degraded.generation).not.toBe(next.generation);
  expect(degraded.snapshot).toBeDefined();
});

test("A12 detail reads the current requested Markdown without waiting for its watcher", async () => {
  const { svc, deps } = setup(undefined, { watched: true });
  const first = await svc.create(w({ title: "原任务", body: "原正文" }), desktop);
  const second = await svc.create(w({ title: "旁边任务" }), desktop);
  expect(svc.read(first.id).title).toBe("原任务");
  const read = vi.spyOn(deps.files, "read");
  try {
    expect(svc.read(first.id).title).toBe("原任务");
    expect(read.mock.calls.filter(([relative]) => relative === first.path)).toHaveLength(1);
    expect(read.mock.calls.filter(([relative]) => relative === second.path)).toHaveLength(0);
    const file = deps.files.abs(first.path);
    writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { title: "磁盘新标题" }));
    const changed = svc.read(first.id);
    expect(changed.title).toBe("磁盘新标题");
    expect(changed.version).not.toBe(first.version);
    expect(changed.editHash).not.toBe(first.editHash);
    expect(changed.inputHash).toBe(first.inputHash);
  } finally {
    read.mockRestore();
  }
});

test("A12 detail rechecks its own missing path against the entire verified kind", async () => {
  const { svc, deps } = setup(undefined, { watched: true });
  const first = await svc.create(w({ title: "需要移动的任务" }), desktop);
  expect(svc.read(first.id).path).toBe(first.path);
  const moved = path.posix.join(path.posix.dirname(first.path), "moved-" + path.posix.basename(first.path));
  renameSync(deps.files.abs(first.path), deps.files.abs(moved));
  expect(svc.read(first.id)).toMatchObject({ id: first.id, title: first.title, path: moved });
  rmSync(deps.files.abs(moved));
  expect(() => svc.read(first.id)).toThrow("不存在");
});

test("A12 requested detail verification preserves watched dependency updates and independently verified write reads", async () => {
  const { svc, repo, deps } = setup(undefined, { watched: true });
  const first = await svc.create(w({ title: "前置旧名" }), desktop);
  const dependent = await svc.create(w({ title: "后续", prerequisiteIds: [first.id] }), desktop);
  expect(svc.read(dependent.id).waitingReasons).toEqual([expect.stringContaining("前置旧名")]);
  const file = deps.files.abs(first.path);
  writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { title: "前置监听更新" }));
  // This is an edit to a different task path. The ordinary UI dependency graph
  // keeps the existing watched-model contract rather than promising a full scan.
  repo.invalidatePaths([first.path]);
  expect(svc.read(dependent.id).waitingReasons).toEqual([expect.stringContaining("前置监听更新")]);
  writeFileSync(file, patchFrontmatter(readFileSync(file, "utf8"), { title: "执行前的核盘更新" }));
  const verified = vi.spyOn(repo, "snapshotKind");
  try {
    expect(svc.readCurrent(dependent.id).waitingReasons).toEqual([expect.stringContaining("执行前的核盘更新")]);
    expect(verified).toHaveBeenCalledWith("task", "verify");
    expect(svc.read(dependent.id).waitingReasons).toEqual([expect.stringContaining("执行前的核盘更新")]);
  } finally {
    verified.mockRestore();
  }
});

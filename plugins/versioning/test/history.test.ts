import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VaultFiles } from "@huhu/vault";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GitRunner } from "../src/engine/git.js";
import { FileHistory } from "../src/engine/history.js";
import { guardRestoredContent } from "../src/engine/index.js";
import { MANAGED_VERSIONS } from "../src/engine/managed-history.js";

function setup() {
  using cleanup = new DisposableStack();
  const root = mkdtempSync(path.join(tmpdir(), "huhu-h-"));
  cleanup.defer(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  let t = 0;
  const files = new VaultFiles(root);
  const h = new FileHistory(files, () => new Date(Date.UTC(2026, 10, 10, 0, 0, ++t)));
  return Object.assign(cleanup.move(), { root, files, h });
}
const put = (root: string, rel: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), text);
};

describe("文件历史", () => {
  test("首次命名版本不复制用户项目模板，也不改写项目 Git 与换行", async () => {
    using vault = setup();
    const { root, files, h } = vault;
    using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-template-"));
    const template = temp.path;
    const marker = "项目专属模板";
    put(template, "description", marker);
    put(template, "info/exclude", "仅限项目.md\n");
    vi.stubEnv("GIT_TEMPLATE_DIR", template);
    try {
      await new GitRunner({ workTree: root }).run(["init", "--quiet"]);
      const project = path.join(root, ".git");
      expect(readFileSync(path.join(project, "description"), "utf8")).toBe(marker);
      const config = readFileSync(path.join(project, "config"));
      const text = "同一份正文\r\n第二行\n";
      put(root, "议程.md", text);
      const entry = await h.record("议程.md", "checkpoint", "初稿", files.currentVersion("议程.md")!);
      expect(entry).toMatchObject({ title: "初稿", source: "checkpoint" });
      const privateGit = path.join(root, ".huhu/history/git");
      expect(existsSync(path.join(privateGit, "description"))).toBe(false);
      expect(existsSync(path.join(privateGit, "info/exclude"))).toBe(false);
      expect(await new FileHistory(files).read(entry!)).toBe(text);
      expect(readFileSync(path.join(project, "description"), "utf8")).toBe(marker);
      expect(readFileSync(path.join(project, "config"))).toEqual(config);
      expect(existsSync(path.join(project, "index"))).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("受管历史同一时间按标识选择最新版本，且仍核验其余历史对象", async () => {
    using vault = setup();
    const { root, files } = vault;
    const rel = "Memories/记录.md";
    const entityId = "mem-history01";
    const history = new FileHistory(
      files,
      () => new Date("2026-11-10T12:00:00Z"),
      () => ({ id: entityId, blocked: false }),
    );
    const first = "第一版\r\n";
    const second = "第二版\n";
    put(root, rel, first);
    await history.record(rel, "checkpoint", "第一个检查点");
    put(root, rel, second);
    await history.record(rel, "checkpoint", "第二个检查点");

    const [latest, older] = await history.timeline(rel);
    expect(latest!.at).toBe(older!.at);
    expect(latest!.id.localeCompare(older!.id)).toBeGreaterThan(0);
    const latestText = await history.read(latest!);
    put(root, rel, latestText);
    expect(await history.record(rel, "external")).toBeNull();
    expect(await history.timeline(rel)).toEqual([latest, older]);

    put(root, `${MANAGED_VERSIONS}${entityId}/${older!.id}.json`, "{broken");
    await expect(history.record(rel, "external")).rejects.toBeInstanceOf(SyntaxError);
    expect(readFileSync(path.join(root, rel), "utf8")).toBe(latestText);
  });

  test("记录版本；内容未变不产生新版本；时间线最新在前；读取历史内容", async () => {
    using vault = setup();
    const { root, h } = vault;
    put(root, "n.md", "v1");
    const e1 = await h.record("n.md", "edit");
    expect(await h.record("n.md", "edit")).toBeNull();
    put(root, "n.md", "v2");
    await h.record("n.md", "edit");
    put(root, "n.md", "v3");
    await h.record("n.md", "edit");
    const tl = await h.timeline("n.md");
    expect(tl).toHaveLength(3);
    expect(await h.read(tl[0]!)).toBe("v3");
    expect(await h.read(tl[2]!)).toBe("v1");
    expect(e1?.id).toBe(tl[2]?.id);
  });
  test("命名版本：内容未变也保留；标题与来源出现在时间线", async () => {
    using vault = setup();
    const { root, h } = vault;
    put(root, "n.md", "v1");
    await h.record("n.md", "edit");
    await h.record("n.md", "checkpoint", "定稿前");
    const tl = await h.timeline("n.md");
    expect(tl.map((e) => [e.source, e.title])).toEqual([
      ["checkpoint", "定稿前"],
      ["edit", null],
    ]);
  });
  test("ACC-VS-01 修改 3 次后改名：新路径的历史包含改名前的全部版本", async () => {
    using vault = setup();
    const { root, h } = vault;
    for (const v of [
      "第一版内容很长很长很长",
      "第一版内容很长很长很长\n第二版新增",
      "第一版内容很长很长很长\n第二版新增\n第三版新增",
    ]) {
      put(root, "N.md", v);
      await h.record("N.md", "edit");
    }
    renameSync(path.join(root, "N.md"), path.join(root, "M.md"));
    await h.recordMove("N.md", "M.md");
    const tl = await h.timeline("M.md");
    expect(tl.length).toBeGreaterThanOrEqual(4);
    expect(tl.map((e) => e.path)).toContain("N.md");
    expect(await h.read(tl[tl.length - 1]!)).toBe("第一版内容很长很长很长");
  });
  describe("两篇笔记有相同初稿和独立修订", () => {
    let fixture: ReturnType<typeof setup>;
    let active: Promise<void>;
    const shared = "两份笔记最初的正文完全相同。";
    async function prepare() {
      fixture = setup();
      const { root, h } = fixture;
      for (const [name, text] of [
        ["保留.md", shared],
        ["旧名.md", shared],
        ["旧名.md", shared + "\n待遗忘修订"],
        ["保留.md", "独立笔记的新版本"],
      ] as const) {
        put(root, name, text);
        expect(await h.record(name, "edit")).toMatchObject({ path: name });
      }
    }
    beforeEach(() => {
      active = prepare();
      return active;
    });
    afterEach(async () => {
      // A runner timeout does not cancel Git reads or the rest of the async callback.
      const owned = fixture;
      await Promise.allSettled([active]);
      owned?.[Symbol.dispose]();
    });
    test("改名后的时间线和遗忘清理不会追溯到正文相同的另一篇笔记", () => {
      active = verifyRenamedHistory();
      return active;
    });
    async function verifyRenamedHistory() {
      const { root, h } = fixture;
      renameSync(path.join(root, "旧名.md"), path.join(root, "新名.md"));
      await h.recordMove("旧名.md", "新名.md");

      const timeline = await h.timeline("新名.md");
      expect(timeline.map(({ path }) => path)).toEqual(["新名.md", "旧名.md", "旧名.md"]);
      expect(await h.read(timeline.at(-1)!)).toBe(shared);

      const result = await h.purge({
        ids: new Set(),
        paths: new Set(["新名.md"]),
        sources: new Set(),
        sensitive: () => false,
      });
      expect(result.paths).toEqual(new Set(["旧名.md", "新名.md"]));
      expect(await h.timeline("新名.md")).toEqual([]);
      const retained: string[] = [];
      for (const entry of await h.timeline("保留.md")) retained.push(await h.read(entry));
      expect(retained).toEqual(["独立笔记的新版本", shared]);
    }
  });
  test("ACC-VS-02 恢复：先留下「恢复前」版本，内容等于所选旧版本；当前版本过期被拒", async () => {
    using vault = setup();
    const { root, files, h } = vault;
    put(root, "n.md", "old");
    await h.record("n.md", "edit");
    put(root, "n.md", "new");
    await h.record("n.md", "edit");
    put(root, "n.md", "未保存的修改"); // 当前内容含未记录的修改
    const target = (await h.timeline("n.md")).find((e) => e.source === "edit" && true && true)!;
    const oldest = (await h.timeline("n.md")).at(-1)!;
    await expect(h.restore("n.md", oldest.id, "stale-version")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const cur = files.read("n.md")!.version;
    const r = await h.restore("n.md", oldest.id, cur);
    expect(r.checkpoint?.title).toBe("恢复前");
    expect(readFileSync(path.join(root, "n.md"), "utf8")).toBe("old");
    const tl = await h.timeline("n.md");
    const before = tl.find((e) => e.title === "恢复前")!;
    expect(await h.read(before)).toBe("未保存的修改"); // 未保存的修改没有丢
    expect(target).toBeDefined();
    expect(tl[0]?.source).toBe("restore");
  });
  test("只记录文本文件；≥10 MiB 与 .huhu/ 下的不记录；不创建也不影响用户自己的 .git", async () => {
    using vault = setup();
    const { root, h } = vault;
    put(root, "img.png", "binary");
    put(root, ".huhu/x.json", "{}");
    put(root, "big.md", "x".repeat(10 * 1024 * 1024 + 1));
    expect(await h.record("img.png", "edit")).toBeNull();
    expect(await h.record(".huhu/x.json", "edit")).toBeNull();
    expect(await h.record("big.md", "edit")).toBeNull();
    expect(existsSync(path.join(root, ".git"))).toBe(false);
    execFileSync("git", ["init", "-q", root]);
    put(root, "n.md", "hi");
    await h.record("n.md", "edit");
    // 用户自己的仓库没有被写入任何提交（shadow 仓库独立）
    expect(() => execFileSync("git", ["-C", root, "log", "--oneline"], { stdio: "pipe" })).toThrow();
    expect(execFileSync("git", ["-C", root, "status", "--porcelain"], { encoding: "utf8" })).toContain("n.md");
  });
  test("没有历史的文件时间线为空；越界路径被拒", async () => {
    using vault = setup();
    const { h } = vault;
    expect(await h.timeline("nope.md")).toEqual([]);
    await expect(h.timeline("../x.md")).rejects.toMatchObject({ code: "PATH_OUTSIDE_VAULT" });
  });
});

describe("恢复保护（ACC-VS-04）", () => {
  test("恢复拒绝越界路径并核对任务的数据版本", () => {
    expect(() => guardRestoredContent("../x.md", "test")).toThrow();
    const task = "---\nhuhu: {kind: task, id: task-1, schema: 3}\ntitle: t\n---\n";
    expect(guardRestoredContent(".huhu/tasks/items/t.md", task)).toBe(task);
    expect(() => guardRestoredContent(".huhu/tasks/items/t.md", task.replace("schema: 3", "schema: 1"))).toThrow(
      /schema 3/,
    );
  });
  test("restore 钩子：先 transform 再写入，写入后触发 afterWrite", async () => {
    using vault = setup();
    const { root, files, h } = vault;
    put(root, "Automations/r.md", "---\nenabled: true\n---\nx\n");
    await h.record("Automations/r.md", "edit");
    put(root, "Automations/r.md", "---\nenabled: false\n---\ny\n");
    await h.record("Automations/r.md", "edit");
    const oldest = (await h.timeline("Automations/r.md")).at(-1)!;
    let after = "";
    await h.restore("Automations/r.md", oldest.id, files.read("Automations/r.md")!.version, {
      transform: (t) => t.replace("enabled: true", "enabled: false"),
      afterWrite: (t) => {
        after = t;
      },
    });
    expect(readFileSync(path.join(root, "Automations/r.md"), "utf8")).toBe("---\nenabled: false\n---\nx\n");
    expect(after).toContain("enabled: false");
  });

  test("中文文件名：时间线路径不被转义，历史内容可读", async () => {
    using vault = setup();
    const { root, h } = vault;
    put(root, "知识库/周报.md", "第一周");
    await h.record("知识库/周报.md", "edit");
    put(root, "知识库/周报.md", "第二周");
    await h.record("知识库/周报.md", "edit");
    const tl = await h.timeline("知识库/周报.md");
    expect(tl.map((e) => e.path)).toEqual(["知识库/周报.md", "知识库/周报.md"]);
    expect(await h.read(tl[1]!)).toBe("第一周");
  });
});

describe("审计回归", () => {
  test("history.read 拒绝以 -- 开头的 id（git 选项注入）", async () => {
    using vault = setup();
    const { root, h } = vault;
    put(root, "n.md", "x");
    await h.record("n.md", "edit");
    await expect(h.read({ id: "--output=/tmp/pwned", path: "n.md" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(existsSync("/tmp/pwned:n.md")).toBe(false);
  });
  test("ACC-VS-03：任务恢复旧输入，但 status / completedAt / origin / <comments> 保持当前值", () => {
    const head = (title: string, status: string, done: string, origin: string) =>
      `---\nhuhu: {kind: task, id: task-1, schema: 3}\ntitle: ${title}\ntype: human\nstatus: ${status}\ncompletedAt: ${done}\norigin: {kind: ${origin}}\n---\n`;
    const old = `${head("旧标题", "open", "null", "desktop")}\n<task>\n\n旧正文\n\n</task>\n`;
    const cur = `${head("新标题", "completed", "2026-11-10T00:00:00Z", "desktop")}\n<task>\n\n新正文\n\n</task>\n\n<comments>\n\n<comment id="c1" at="2026-11-10T00:00:00Z" source="human">\n\n保留我\n\n</comment>\n\n</comments>\n`;
    const out = guardRestoredContent(".huhu/tasks/items/t--task-1.md", old, cur);
    expect(out).toContain("title: 旧标题");
    expect(out).toContain("旧正文");
    expect(out).not.toContain("新正文");
    expect(out).toContain("status: completed");
    expect(out).toContain("completedAt: 2026-11-10T00:00:00Z");
    expect(out).toContain("kind: desktop");
    expect(out).toContain("保留我"); // 评论区段整体保留
  });
  test("恢复到旧版（schema 1）任务文件被拒绝", () => {
    const v1 = "---\nhuhu: {kind: task, id: task-1, schema: 1}\ntitle: 旧\ncompleted: false\n---\n正文\n";
    expect(() => guardRestoredContent(".huhu/tasks/items/t--task-1.md", v1, "")).toThrow(/schema 3/);
  });
  test("恢复任务历史保留当前依赖，新恢复的文件不写入历史边", () => {
    const task = (before: string) =>
      `---\nhuhu: {kind: task, id: task-1, schema: 3}\ntitle: t\nstatus: open\nprerequisiteIds: [${before}]\n---\n`;
    const history = task("task-old");
    const restored = guardRestoredContent(".huhu/tasks/items/t--task-1.md", history, task("task-current"));
    expect(restored).toContain("task-current");
    expect(restored).not.toContain("startAt");
    expect(() =>
      guardRestoredContent(
        ".huhu/tasks/items/t--task-1.md",
        history.replace("status: open", "status: open\nstartAt: null"),
      ),
    ).toThrow(/已移除/);
    expect(restored).not.toContain("task-old");
    expect(guardRestoredContent(".huhu/tasks/items/t--task-1.md", history)).not.toContain("task-old");
  });
});

test.each(["tombstone", "owner", "content"])("已读取历史后 %s 边界变化，不允许把旧正文写回", async (reason) => {
  using vault = setup();
  const { root, files } = vault;
  const rel = "Memories/历史恢复.md";
  let changed = false;
  const history = new FileHistory(
    files,
    undefined,
    () => ({
      id: changed && reason === "owner" ? "mem-reused01" : "mem-history01",
      blocked: changed && reason === "tombstone",
    }),
    (_path, bytes) => !changed || reason !== "content" || !Buffer.from(bytes).toString("utf8").includes("旧正文"),
  );
  put(root, rel, "旧正文\n");
  const selected = await history.record(rel, "checkpoint", "原始");
  put(root, rel, "当前正文\n");
  const before = files.read(rel)!;
  await expect(
    history.restore(rel, selected!.id, before.version, {
      beforeWrite: () => {
        changed = true;
      },
    }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(files.read(rel)?.version).toBe(before.version);
  expect(readFileSync(path.join(root, rel))).toEqual(before.bytes);
});

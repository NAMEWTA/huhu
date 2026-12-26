import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VaultFiles } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { GitRunner } from "../src/engine/git.js";
import { FileHistory } from "../src/engine/history.js";

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
const oldName = "旧名.md";
const currentName = "当前.md";
const sibling = "独立.md";
const copyName = "副本.md";
const firstOwner = "synthetic-workbench-A";
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-shadow-pages-"));
  dirs.push(root);
  const shadow = path.join(root, ".huhu/history/git");
  mkdirSync(shadow, { recursive: true });
  const empty = path.join(root, "empty-git-config");
  writeFileSync(empty, "");
  const git = (args: readonly string[], input?: string) =>
    execFileSync("git", ["--git-dir=" + shadow, "--work-tree=" + root, ...args], {
      encoding: "utf8",
      ...(input !== undefined && { input }),
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: empty,
        GIT_CONFIG_COUNT: "0",
        GIT_CONFIG_PARAMETERS: undefined,
        GIT_ALLOW_PROTOCOL: "file",
      },
    });
  git(["init", "--quiet", "--template=", "--initial-branch=main"]);
  const commits: {
    mark: number;
    title: string;
    file: string;
    content: string;
    changes: string[];
    relevant: boolean;
  }[] = [];
  const record = (file: string, content: string, title: string, changes: string[], relevant: boolean) => {
    commits.push({ mark: commits.length + 1, title, file, content, changes, relevant });
  };
  const inline = (file: string, body: string) => [`M 100644 inline "${file}"`, `data ${Buffer.byteLength(body)}`, body];
  // A fixed synthetic linear history with equal timestamps; the real parent order,
  // not date or OID order, determines every entry across the third page.
  for (let i = 0; i < 57; i++) {
    const body = `old-${i}\n`;
    record(oldName, body, `edit||${oldName}`, inline(oldName, body), true);
    if (i === 12) record(oldName, body, `checkpoint|旧名空检查点|${oldName}`, [], true);
    if (i === 25) record(sibling, "独立内容\n", `edit||${sibling}`, inline(sibling, "独立内容\n"), false);
  }
  record(currentName, "old-56\n", "edit|", [`R "${oldName}" "${currentName}"`], true);
  for (let i = 0; i < 57; i++) {
    const body = `current-${i}\n`;
    record(currentName, body, `edit||${currentName}`, inline(currentName, body), true);
    if (i === 20) record(currentName, body, `checkpoint|当前空检查点|${currentName}`, [], true);
    if (i === 40) record(copyName, body, `edit||${copyName}`, [`C "${currentName}" "${copyName}"`], false);
  }
  const data = (s: string) => `data ${Buffer.byteLength(s)}\n${s}\n`;
  let stream = "";
  for (const c of commits) {
    stream += `commit refs/heads/main\nmark :${c.mark}\ncommitter Fixture <fixture@example.invalid> 1790000000 +0000\n`;
    stream += data(c.title);
    if (c.mark > 1) stream += `from :${c.mark - 1}\n`;
    for (const change of c.changes) stream += change + "\n";
    stream += "\n";
  }
  git(["fast-import", "--quiet", "--done"], stream + "done\n");
  const all = git(["rev-list", "--first-parent", "refs/heads/main"]).trim().split("\n").reverse();
  expect(all).toHaveLength(commits.length);
  const expected = commits
    .filter((c) => c.relevant)
    .map((c) => ({ id: all[c.mark - 1]!, path: c.file, content: c.content, title: c.title.split("|")[1] || null }))
    .reverse();
  writeFileSync(path.join(root, currentName), "current-56\n");
  writeFileSync(path.join(root, sibling), "独立内容\n");
  writeFileSync(path.join(root, copyName), "current-40\n");
  const files = new VaultFiles(root);
  const history = new FileHistory(files);
  return { root, files, history, expected, git, copyId: all[commits.find((c) => c.file === copyName)!.mark - 1]! };
}
const opts = { owner: firstOwner };
test("Shadow 真父序三页：50/50/余项，保留改名前后空检查点、同时间、复制不混入独立文件", async () => {
  const { history, expected } = fixture();
  const spy = vi.spyOn(GitRunner.prototype, "run");
  const a = await history.timelinePage(currentName, opts);
  expect(a.entries).toHaveLength(50);
  expect(a.next).toBeTruthy();
  const b = await history.timelinePage(currentName, { ...opts, cursor: a.next! });
  expect(b.entries).toHaveLength(50);
  expect(b.next).toBeTruthy();
  const c = await history.timelinePage(currentName, { ...opts, cursor: b.next! });
  expect(c.entries).toHaveLength(expected.length - 100);
  expect(c.next).toBeNull();
  const collected = [...a.entries, ...b.entries, ...c.entries];
  expect(collected.map(({ id, path, title }) => ({ id, path, title }))).toEqual(
    expected.map(({ id, path, title }) => ({ id, path, title })),
  );
  expect(new Set(collected.map(({ at }) => at)).size).toBe(1);
  expect(collected.map(({ title }) => title)).toContain("旧名空检查点");
  expect(collected.map(({ title }) => title)).toContain("当前空检查点");
  expect(await history.read(collected.at(-1)!)).toBe(expected.at(-1)!.content);
  const calls = spy.mock.calls.map(([args]) => args);
  const logs = calls.filter((args) => args.includes("log") || args.includes("rev-list"));
  expect(logs.length).toBeGreaterThan(3);
  expect(logs.every((args) => args.includes("--max-count=50") || args.includes("--max-count=1"))).toBe(true);
  expect(logs.some((args) => args.includes("--max-count=50"))).toBe(true);
  // The original complete read still returns all ordinary history, using the very same bounded parent reader.
  expect((await history.timeline(currentName)).map(({ id }) => id)).toEqual(expected.map(({ id }) => id));
});

test("原公开数组完整读取同一普通文件也不能再产生无界 log/rev-list 输出", async () => {
  const { history, expected } = fixture();
  const spy = vi.spyOn(GitRunner.prototype, "run");
  const all = await history.timeline(currentName);
  const logs = spy.mock.calls.map(([args]) => args).filter((args) => args.includes("log") || args.includes("rev-list"));
  expect(logs.length).toBeGreaterThan(3);
  expect(logs.every((args) => args.includes("--max-count=50") || args.includes("--max-count=1"))).toBe(true);
  expect(all.map(({ id }) => id)).toEqual(expected.map(({ id }) => id));
});

test("同一旁支复制拥有自己的开始，邻文件均不出现在所选历史", async () => {
  const { history, copyId } = fixture();
  const copy = await history.timelinePage(copyName, opts);
  expect(copy.entries.map(({ id, path }) => ({ id, path }))).toEqual([{ id: copyId, path: copyName }]);
  expect(copy.next).toBeNull();
  const other = await history.timelinePage(sibling, opts);
  expect(other.entries.map(({ path }) => path)).toEqual([sibling]);
  expect(other.next).toBeNull();
  const nonexistent = await history.timelinePage("暂无历史.md", opts);
  expect(nonexistent.entries).toEqual([]);
  expect(nonexistent.next).toBeNull();
});

test("普通工作台游标绑定同一文件与主体；真实新检查点后旧父页拒绝而新首页准确", async () => {
  const { root, history } = fixture();
  const first = await history.timelinePage(currentName, opts);
  const cursor = first.next!;
  await expect(history.timelinePage(sibling, { ...opts, cursor })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  await expect(history.timelinePage(currentName, { owner: "synthetic-workbench-B", cursor })).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  const aborted = new AbortController();
  aborted.abort();
  const spy = vi.spyOn(GitRunner.prototype, "run");
  await expect(history.timelinePage(currentName, { ...opts, cursor, signal: aborted.signal })).rejects.toBeDefined();
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
  writeFileSync(path.join(root, currentName), "用户普通新正文\n");
  const saved = await history.record(currentName, "checkpoint", "刚保存");
  await expect(history.timelinePage(currentName, { ...opts, cursor })).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  const reloaded = await history.timelinePage(currentName, opts);
  expect(reloaded.entries[0]?.id).toBe(saved?.id);
  expect(reloaded.entries[0]?.title).toBe("刚保存");
});

test("直接选中第三页真实旧版可定位，原精确恢复仍保留当前检查点", async () => {
  const { history, files, expected } = fixture();
  const target = expected[105]!;
  let selected = await history.timelinePage(currentName, { ...opts, anchor: target.id });
  while (!selected.entries.length && selected.next)
    selected = await history.timelinePage(currentName, { ...opts, cursor: selected.next });
  expect(selected.entries[0]?.id).toBe(target.id);
  expect(selected.entries[0]?.path).toBe(target.path);
  const current = files.read(currentName)!;
  await expect(history.restore(currentName, target.id, "obsolete-version")).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  const result = await history.restore(currentName, target.id, current.version);
  expect(files.read(currentName)?.bytes.toString("utf8")).toBe(target.content);
  expect(result.checkpoint?.title).toBe("恢复前");
  expect(await history.read(result.checkpoint!)).toBe(current.bytes.toString("utf8"));
});

test("真实普通改名发生后旧父页不能无声接续，重读新名仍可返回早期版本", async () => {
  const { root, history, expected } = fixture();
  const first = await history.timelinePage(currentName, opts);
  const nextName = "重新命名.md";
  renameSync(path.join(root, currentName), path.join(root, nextName));
  await history.recordMove(currentName, nextName);
  await expect(history.timelinePage(currentName, { ...opts, cursor: first.next! })).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  let page = await history.timelinePage(nextName, opts);
  expect(page.entries[0]?.path).toBe(nextName);
  while (page.next) page = await history.timelinePage(nextName, { ...opts, cursor: page.next });
  expect(page.entries.at(-1)?.id).toBe(expected.at(-1)?.id);
});

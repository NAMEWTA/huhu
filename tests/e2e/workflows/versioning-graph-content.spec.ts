import { expect, test } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const files = [
  { path: "甲 目录/同名 稿.md", before: "甲的旧稿\n", after: "甲的新稿\n第二行\n", additions: 2, deletions: 1 },
  { path: "乙 目录/同名 稿.md", before: "乙的原文", after: "乙的原文\n", additions: 1, deletions: 1 },
  { path: "空 文件.txt", before: null, after: "", additions: 0, deletions: 0 },
  { path: "仅换行.txt", before: null, after: "\n", additions: 1, deletions: 0 },
];
const moves = [
  { from: ".agents/private-before.md", to: "public-after.md", marker: "受保护旧名正文" },
  { from: "public-before.md", to: ".agents/private-after.md", marker: "受保护新名正文" },
];

function prepare(root: string) {
  const git = initGraphRepository(root);
  git("config", "core.autocrlf", "false");
  const write = (path: string, text: string) => writeFileSync(join(root, path), text);
  for (const dir of ["甲 目录", "乙 目录", ".agents"]) mkdirSync(join(root, dir), { recursive: true });
  for (const { path, before } of files) if (before !== null) write(path, before);
  for (const { from, marker } of moves) write(from, marker + "\n旧\n");
  const originals = files.filter((f) => f.before !== null).map((f) => f.path);
  git("add", "-f", "--", ...originals, ...moves.map((m) => m.from));
  git("commit", "-qm", "正文基线");
  const parent = git("rev-parse", "HEAD");
  for (const { path, after } of files) write(path, after);
  for (const { from, to, marker } of moves) {
    git("mv", "--", from, to);
    write(to, marker + "\n新\n");
  }
  git("add", "-f", "--", ...files.map((f) => f.path), ...moves.map((m) => m.to));
  git("commit", "-qm", "按路径读取正文");
  const id = git("rev-parse", "HEAD");
  // Each hidden rename contributes a real +1 −1 that must be excluded from totals.
  const stats = git("diff", "-M", "--numstat", "-z", parent, id);
  for (const { from, to } of moves) expect(stats).toContain(`1\t1\t\0${from}\0${to}\0`);
  for (const { path, additions, deletions } of files) expect(stats).toContain(`${additions}\t${deletions}\t${path}\0`);
  write("乙 目录/同名 稿.md", "未提交的本地修改\n");
  return { id, parent };
}

test("B02 受限改名双向隐藏，中文空格同名文件、空文件与仅换行按完整路径回读", async () => {
  test.setTimeout(90_000);
  let revision!: ReturnType<typeof prepare>;
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ versioning: true }, (root) => {
      revision = prepare(root);
    }),
  );
  try {
    await engineReady(page);
    const { id, parent } = revision;
    const snapshot = () => ({
      head: runGraphGit(vault, ["rev-parse", "HEAD"]),
      refs: runGraphGit(vault, ["show-ref"]),
      index: readFileSync(join(vault, ".git", "index")),
      files: [...files.map((f) => f.path), ...moves.map((m) => m.to)].map((path) => readFileSync(join(vault, path))),
    });
    const initial = snapshot();
    expect(initial.head).toBe(id);
    const commit = await call<{ changes: unknown[] }>(page, "git.history", { request: { kind: "commit", id } });
    expect(commit).toMatchObject({ kind: "commit", parent, restricted: true, truncated: false });
    expect(commit.changes).toHaveLength(files.length);
    const read = (path: string) => call(page, "git.history", { request: { kind: "file", id, parent, path } });
    for (const { from, to } of moves) {
      for (const path of [from, to]) {
        // The public source isn't a destination. It must not resolve to its private successor.
        const missing = path === "public-before.md";
        const side = { kind: missing ? "unavailable" : "restricted" };
        expect(await read(path)).toEqual({
          kind: "file",
          id,
          parent,
          path,
          oldPath: null,
          before: side,
          after: side,
          ...(missing && { comparisonError: "当前比较中没有该文件的变更。" }),
        });
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await page.getByTestId("versioning-nav-git").click();
    await page.getByRole("button", { name: "提交历史", exact: true }).click();
    const graph = page.getByTestId("git-page").getByTestId("commit-graph");
    await graph.locator(`tr[data-commit="${id}"]`).getByRole("button").press("Enter");
    const details = graph.getByRole("complementary", { name: "所选提交详情" });
    await expect(details.getByText("受保护的路径已隐藏，不计入统计。")).toBeVisible();
    const list = details.getByRole("region", { name: "变更文件", exact: true });
    await expect(list.locator(".hu-graph-stats")).toHaveText("+4 −2");
    await list.getByRole("button", { name: "切换为路径列表" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(files.length);
    const rendered = await details.evaluate((pane) => [
      pane.textContent,
      ...Array.from(pane.querySelectorAll("[title], [aria-label]"), (el) => [
        el.getAttribute("title"),
        el.getAttribute("aria-label"),
      ]),
    ]);
    for (const { from, to, marker } of moves) {
      for (const hidden of [from, to, marker]) {
        const token = hidden.split("/").at(-1)!;
        expect(JSON.stringify(commit)).not.toContain(token);
        expect(JSON.stringify(rendered)).not.toContain(token);
      }
    }

    for (const { path, before, after, additions, deletions } of files) {
      const status = before === null ? "A" : "M";
      expect(commit.changes).toContainEqual({ path, oldPath: null, status, additions, deletions });
      expect(await read(path)).toEqual({
        kind: "file",
        id,
        parent,
        path,
        oldPath: null,
        before: before === null ? { kind: "absent" } : { kind: "text", text: before },
        after: { kind: "text", text: after },
      });
      const row = list.getByRole("listitem").locator(`button[title="${path}"]`);
      await expect(row).toContainText(`${status} · +${additions} −${deletions}`);
      await row.press("Enter");
      await expect(row).toHaveAttribute("aria-pressed", "true");
      const diff = details.getByRole("region", { name: "差异 " + path, exact: true });
      await expect(diff).toContainText("第一父提交 " + parent.slice(0, 12));
      await expect(diff).toContainText(id.slice(0, 12));
      if (before === null) await expect(diff).toContainText("此版本无文件");
      else await expect(diff).toContainText(before.trimEnd());
      await details.getByRole("tab", { name: "文件内容", exact: true }).click();
      const pre = details.getByRole("region", { name: "文件预览" }).locator("pre");
      await expect(pre).toHaveJSProperty("textContent", after);
    }
    expect(snapshot()).toEqual(initial);
  } finally {
    await close();
  }
});

import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { graphGitOverrides, initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { packageManifest } from "../helpers/package-manifest.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("B07 实库隐藏和清空只改变树，保留暂存后编辑、搜索和导出集合", async () => {
  test.setTimeout(120_000);
  using output = mkdtempDisposableSync(join(tmpdir(), "b07-witness-"));
  const name = "ordinary.md";
  const term = "bsevendisplaywitness";
  const text = "# 未暂存的编辑\n\n" + term + "\n";
  const ignore = "# 合成库自己的规则\n*.ignored\n";
  const { page, vault, close } = await openOwnedApp(
    graphGitOverrides(output.path),
    withPluginChoices({ versioning: true, notes: true }, (root) => {
      const git = initGraphRepository(root);
      git("config", "core.autocrlf", "false");
      writeFileSync(join(root, ".gitignore"), ignore, { flag: "wx" });
      writeFileSync(join(root, name), "# 初始正文\n", { flag: "wx" });
      git("add", "--", name, ".gitignore");
      git("commit", "-qm", "显示规则基线");
      writeFileSync(join(root, name), "# 已暂存的一版\n");
      git("add", "--", name);
      writeFileSync(join(root, name), text);
    }),
  );
  try {
    await engineReady(page);
    const git = (...args: string[]) => runGraphGit(vault, args);
    const porcelain = () => git("status", "--porcelain=v1", "-z", "-uall");
    const initial = porcelain();
    const state = await call<{ version: string; displayIgnore: string }>(page, "notes.hidden.get", {});
    expect(state.displayIgnore).toBe("");
    // Account explicitly for first use, then compare the entire repository on every edit.
    expect(
      await call(page, "notes.hidden.set", {
        kind: "displayRules",
        displayIgnore: "",
        expectedVersion: state.version,
      }),
    ).toMatchObject({ displayIgnore: "" });
    const raw = porcelain();
    const added = raw.split("\0").filter((entry) => !initial.split("\0").includes(entry));
    expect(added).toContain("?? .huhu/notes/ui-preferences.json");
    for (const entry of added) {
      expect(entry).toMatch(/^\?\? \.huhu\/(?:notes\/ui-preferences\.json|runtime\/[^/]+\/idempotency\.ndjson)$/);
    }
    expect(raw.split("\0").filter((entry) => !added.includes(entry))).toEqual(initial.split("\0"));
    const hits = async () =>
      (await call<{ hits: { path: string }[] }>(page, "vault.search", { query: term })).hits.map((hit) => hit.path);
    await expect.poll(hits, { timeout: 30_000 }).toEqual([name]);
    const snapshot = async (step: string) => {
      const dest = join(output.path, step + ".zip");
      const receipt = await call<{ path: string; sha256: string; files: number }>(page, "vault.exportPackage", {
        dest,
        purpose: "backup",
      });
      expect(receipt.path).toBe(dest);
      expect(createHash("sha256").update(readFileSync(dest)).digest("hex")).toBe(receipt.sha256);
      const { files } = packageManifest(dest);
      const paths = files.map((file) => file.path);
      expect(paths).toHaveLength(receipt.files);
      expect(paths).not.toContain(".huhu/notes/ui-preferences.json");
      expect(files.find((entry) => entry.path === name)?.sha256).toBe(createHash("sha256").update(text).digest("hex"));
      expect(await hits()).toEqual([name]);
      const status = await call<{ isRepo: boolean; files: { path: string; index: string; worktree: string }[] }>(
        page,
        "git.status",
        {},
      );
      expect(status.isRepo).toBe(true);
      expect(status.files).toContainEqual(expect.objectContaining({ path: name, index: "M", worktree: "M" }));
      expect(readFileSync(join(vault, name), "utf8")).toBe(text);
      expect(readFileSync(join(vault, ".gitignore"), "utf8")).toBe(ignore);
      expect(status.files.some((file) => file.path === ".huhu/notes/ui-preferences.json")).toBe(false);
      expect(porcelain()).toBe(raw);
      return {
        paths,
        workbench: status.files,
        project: raw,
        head: git("rev-parse", "HEAD"),
        index: git("write-tree"),
        staged: git("show", ":" + name),
      };
    };
    const before = await snapshot("initial");
    expect(before.staged).toBe("# 已暂存的一版");
    expect(before.project).toContain("MM " + name);
    const rail = page.locator('[data-region="rail"]');
    for (const hide of [true, false]) {
      await rail.getByRole("button", { name: "设置", exact: true }).click();
      await page.getByTestId("settings-nav-notes").click();
      const edit = page.getByTestId("notes-display-rules-text");
      const rule = "/" + name;
      await expect(edit).toHaveValue(hide ? "" : rule);
      if (hide) await edit.fill(rule);
      else await page.getByTestId("notes-display-rules-clear").click();
      await page.getByTestId("notes-display-rules-save").click();
      await expect(page.getByTestId("notes-display-rules-status")).toHaveText("已保存");
      expect(await call(page, "notes.hidden.get", {})).toMatchObject({ displayIgnore: hide ? rule : "" });
      await rail.getByRole("button", { name: "知识库", exact: true }).click();
      await treeSettled(page);
      if (hide) {
        await expect(page.getByTestId("notes-hidden-manage")).toBeVisible();
        await expect(treeItem(page, name)).toHaveCount(0);
      } else await expect(treeItem(page, name)).toBeVisible();
      expect(await snapshot(hide ? "hidden" : "restored")).toEqual(before);
    }
  } finally {
    await close();
  }
});

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import type { CapabilityDefinition, HuhuApi } from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { expect, test } from "vitest";
import {
  gitWorktrees,
  localGit,
  localWorktreeDirectory,
  registrationProject,
  type WorktreeLocation,
} from "../src/engine/project-worktrees.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { SessionsService } from "../src/engine/sessions.js";
import { registerWorkspaceFiles } from "../src/engine/workspace-files.js";
import { registerWorkspaceWorktrees } from "../src/engine/workspace-worktrees.js";

test("本机普通目录保存原目录，只探测是否在 Git 工作树", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-plain-space-")));
  try {
    const folder = path.join(root, "notes");
    mkdirSync(folder);
    const spaces = new SpaceStore(path.join(root, "spaces"), "local");
    const git = localGit();
    const commands: string[][] = [];
    const registered = await registrationProject(
      (directory, args) => {
        commands.push(args);
        return git(directory, args);
      },
      spaces.localDirectory(folder),
      path,
      localWorktreeDirectory,
    );
    const saved = spaces.save({ name: "笔记目录", root: registered.root }, true);
    expect(registered).toEqual({ root: folder });
    expect(spaces.validateForLaunch(saved.id, saved.revision)).toMatchObject({ root: folder, name: "笔记目录" });
    expect(commands).toEqual([["rev-parse", "--is-inside-work-tree"]]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("本机项目收下仓库之外的工作树，独立 clone 维持同名分支，取消移除保留原盘面", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-project-worktrees-")));
  try {
    const vaultFolder = path.join(root, "vault");
    const project = path.join(root, "app");
    const clone = path.join(root, "atlas");
    const linked = path.join(root, "review");
    const cloneLinked = path.join(root, "atlas-review");
    mkdirSync(vaultFolder);
    mkdirSync(project);
    const git = (cwd: string, ...args: string[]) =>
      execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
    git(project, "init", "-b", "main");
    writeFileSync(path.join(project, "README.md"), "retained");
    git(project, "add", "README.md");
    git(project, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "initial");
    git(project, "clone", "--quiet", ".", clone);
    git(project, "worktree", "add", "-b", "feat/review", linked);
    git(clone, "worktree", "add", "-b", "feat/review", cloneLinked);
    const first = await registrationProject(localGit(), linked, path, localWorktreeDirectory);
    const second = await registrationProject(localGit(), cloneLinked, path, localWorktreeDirectory);
    expect(first).toMatchObject({ root: project, worktree: { root: linked, branch: "feat/review" } });
    expect(second).toMatchObject({ root: clone, worktree: { root: cloneLinked, branch: "feat/review" } });

    const vault = await Vault.open(vaultFolder, { create: true });
    try {
      const spaces = new SpaceStore(path.join(vault.stateDir, "homecli", "spaces"), "local", undefined, {
        vaultRoot: vault.files.root,
      });
      const saved = spaces.save({ name: "App", root: first.root }, true);
      expect(
        spaces.save(
          {
            name: "App review",
            root: (await registrationProject(localGit(), project, path, localWorktreeDirectory)).root,
          },
          true,
        ),
      ).toEqual(saved);
      const calls = new Map<string, CapabilityDefinition>();
      const api = {
        vault: { files: vault.files },
        defineCapability: (item: CapabilityDefinition) => calls.set(item.name, item),
      } as unknown as HuhuApi;
      registerWorkspaceWorktrees(api, spaces);
      registerWorkspaceFiles(api, spaces);
      const context = { caller: "desktop", signal: new AbortController().signal } as never;
      const call = (action: string, fields: object = {}) =>
        calls
          .get(`homecli.workspaces.local.worktree.${action}`)!
          .handler(context, { spaceId: saved.id, spaceRevision: saved.revision, ...fields });

      const repositoryBefore = git(project, "worktree", "list", "--porcelain");
      const opened = (await call("open", { root: linked })) as WorktreeLocation;
      expect(opened).toMatchObject({ spaceId: saved.id, worktree: { root: linked } });
      expect(git(project, "worktree", "list", "--porcelain")).toBe(repositoryBefore);
      expect(spaces.list()).toEqual([saved]);
      const checkout = { spaceId: saved.id, spaceRevision: saved.revision, checkoutRoot: linked };
      const sessions = new SessionsService({
        dir: path.join(vault.stateDir, "homecli", "sessions"),
        vaultId: vault.id,
        spaces,
        core: async () => {
          throw new Error("预览不启动 Core");
        },
        resolve: async () => {
          throw new Error("普通 Shell 使用 Core 默认配置");
        },
        now: () => new Date(),
      });
      expect(await sessions.preview({ ...checkout, provider: "shell" })).toMatchObject({ cwd: linked });
      const previewFile = calls.get("homecli.workspaces.local.files.open")!;
      expect(await previewFile.handler(context, { ...checkout, path: "README.md" })).toMatchObject({
        path: path.join(linked, "README.md"),
        text: "retained",
      });
      await expect(call("open", { root: cloneLinked })).rejects.toMatchObject({ code: "NOT_FOUND" });
      git(linked, "switch", "--detach", "HEAD");
      const detached = await gitWorktrees(localGit(), project, path, localWorktreeDirectory);
      expect(detached[1]).toMatchObject({ branch: null, head: git(project, "rev-parse", "HEAD") });

      const destination = path.join(root, "created");
      mkdirSync(destination);
      expect(await call("create", { dir: destination, branch: "new-tree", checkoutRoot: linked })).toMatchObject({
        spaceId: saved.id,
        worktree: { root: destination, branch: "new-tree" },
      });
      const preview = (await call("previewRemove", { root: linked })) as { revision: string };
      expect(preview).toMatchObject({ dirty: [] });
      expect(readFileSync(path.join(linked, "README.md"), "utf8")).toBe("retained");
      expect((await gitWorktrees(localGit(), project, path, localWorktreeDirectory)).map(({ root }) => root)).toContain(
        linked,
      );
      await call("remove", { root: linked, revision: preview.revision });
      expect((await gitWorktrees(localGit(), project, path, localWorktreeDirectory)).map(({ root }) => root)).toEqual([
        project,
        destination,
      ]);
      expect(readFileSync(path.join(project, "README.md"), "utf8")).toBe("retained");
      expect(readFileSync(path.join(cloneLinked, "README.md"), "utf8")).toBe("retained");
      expect(spaces.list()).toEqual([saved]);
    } finally {
      await vault.close();
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

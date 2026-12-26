import { protectedKindOf } from "@huhu/vault";
import {
  gitHistoryEnvironment,
  GitHistoryPager,
  gitHistoryProjectScope,
  readGitHistory,
  type GitHistoryRequest,
} from "@huhu/contracts/git-history";
import type { CapabilityContext } from "@huhu/kernel";
import { worktreeContent } from "./worktree-content.js";
import { errors } from "@huhu/contracts";
import { type HerdrCore } from "@huhu/herdr-client";
import type { VaultFiles } from "@huhu/vault";
import { launchHash } from "./launch-binding.js";
import type { SpaceStore } from "./spaces.js";
import {
  assertInside,
  selectTargetMachine,
  TargetMachine,
  targetGit,
  targetRelative,
  targetPath,
} from "./target-machine.js";
import { workbenchGit, workbenchGitStatus, workbenchGitSummary } from "./workbench-git.js";
import { gitProject, gitWorktrees, verifyGitCheckout } from "./project-worktrees.js";

export type TargetSelection = { spaceId: string; spaceRevision: number };
export type CheckoutSelection = TargetSelection & { checkoutRoot?: string | undefined };

/** Resolve a single verified remote checkout for file, Git and worktree operations. */
export class TargetWorkspaceFiles {
  private readonly historyPager = new GitHistoryPager();
  constructor(
    protected readonly core: HerdrCore,
    protected readonly spaces: SpaceStore,
    protected readonly files: VaultFiles,
    protected readonly vaultId: string,
  ) {}
  protected async target(input: TargetSelection, signal?: AbortSignal, verifyRoot = true) {
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const target = new TargetMachine(await selectTargetMachine(this.core, space.machineId, signal), signal);
    if (target.binding.coreId !== space.coreId) throw errors.versionConflict("原 Core 已变化，请重新绑定工作区");
    if (verifyRoot && (await target.directory(space.os, space.root)) !== space.root)
      throw errors.versionConflict("目标根目录已变化，请重新绑定工作区");
    return { space, target };
  }

  protected async checkout(input: CheckoutSelection, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const selected = input.checkoutRoot;
    if (!selected) return { space, target, cwd: space.root };
    const tree = await verifyGitCheckout(
      targetGit(target),
      space.root,
      selected,
      targetPath(space.os),
      undefined,
      signal,
    );
    if (targetPath(space.os).relative(tree.root, await target.directory(space.os, tree.root)))
      throw errors.versionConflict("目标工作树目录已变化");
    this.spaces.remote(space.id, space.revision);
    return { space, target, cwd: tree.root };
  }

  async filesList(input: CheckoutSelection, directory: string, signal?: AbortSignal) {
    const { space, target, cwd: root } = await this.checkout(input, signal);
    const relative = directory ? targetRelative(directory) : ".";
    const cwd = await target.directory(space.os, relative, root);
    assertInside(space.os, root, cwd);
    const raw = await target.command(
      space.os,
      'n=0; for f in ./* ./.[!.]* ./..?*; do [ -e "$f" ] || continue; [ ! -L "$f" ] || continue; if [ -d "$f" ]; then k=d; elif [ -f "$f" ]; then k=f; else continue; fi; printf "%s\\0%s\\0" "$k" "${f#./}"; n=$((n+1)); [ "$n" -lt 501 ] || break; done',
      'Get-ChildItem -LiteralPath . -Force | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } | Select-Object -First 501 | ForEach-Object { if($_.PSIsContainer){$k="d"}else{$k="f"}; [Console]::Write($k+[char]0+$_.Name+[char]0) }',
      [],
      cwd,
    );
    const fields = raw.split("\0");
    const entries: { path: string; name: string; directory: boolean }[] = [];
    for (let i = 0; i + 1 < fields.length && entries.length < 500; i += 2) {
      const kind = fields[i];
      const name = fields[i + 1]!;
      if (!name || /[\\/:\p{Cc}]/u.test(name)) continue;
      entries.push({ path: directory ? `${relative}/${name}` : name, name, directory: kind === "d" });
    }
    return { directory, entries, truncated: fields.length > 1001 };
  }

  async file(input: CheckoutSelection, path: string, signal?: AbortSignal) {
    const { space, target, cwd } = await this.checkout(input, signal);
    return target.readFile(space.os, cwd, targetRelative(path));
  }

  private async gitContext(input: CheckoutSelection, signal?: AbortSignal) {
    const { space, target, cwd } = await this.checkout(input, signal);
    const git = (argv: string[], directory = cwd) =>
      target.expect(
        [
          "git",
          "--literal-pathspecs",
          "-c",
          "core.fsmonitor=false",
          "-c",
          `core.hooksPath=${space.os === "win32" ? "NUL" : "/dev/null"}`,
          ...argv,
        ],
        directory,
      );
    const root = (await git(["rev-parse", "--show-toplevel"])).trim();
    if (targetPath(space.os).relative(root, cwd) !== "") throw errors.invalidInput("请选中该 Git 仓库的根目录");
    return { space, target, cwd, git };
  }

  private async reviewedGit(input: CheckoutSelection, signal?: AbortSignal) {
    const { target, space, cwd } = await this.gitContext(input, signal);
    const git = (argv: string[], stdin?: string) =>
      target.run(
        [
          "git",
          "--literal-pathspecs",
          "-c",
          "core.fsmonitor=false",
          "-c",
          "core.quotepath=false",
          "-c",
          `core.hooksPath=${space.os === "win32" ? "NUL" : "/dev/null"}`,
          ...argv,
        ],
        cwd,
        30,
        stdin,
      );
    return workbenchGit(git, [space.machineId, space.coreId, cwd]);
  }

  async gitSummary(input: CheckoutSelection, signal?: AbortSignal) {
    const { target, cwd } = await this.checkout(input, signal);
    return workbenchGitSummary((argv) =>
      target.run(["git", "--no-optional-locks", "-c", "core.fsmonitor=false", ...argv], cwd),
    );
  }

  async gitHistory(input: CheckoutSelection, request: GitHistoryRequest, capability: CapabilityContext) {
    const { signal, caller, subject, requestId } = capability;
    const selected = await this.gitContext(input, signal);
    const reader =
      ({ cwd, target }: typeof selected) =>
      (args: string[], stdin?: string) =>
        target.run(["git", "-c", "core.fsmonitor=false", ...args], cwd, 15, stdin, gitHistoryEnvironment);
    const current = async () => {
      signal.throwIfAborted();
      capability.assertCapabilityCurrent?.();
      const checkout = await this.gitContext(input, signal);
      const scope = await gitHistoryProjectScope(reader(checkout), [
        "homecli-target",
        caller,
        subject ?? requestId,
        this.vaultId,
        checkout.space.id,
        checkout.space.revision,
        checkout.target.binding.coreId,
        checkout.target.machineId,
        checkout.cwd,
      ]);
      signal.throwIfAborted();
      capability.assertCapabilityCurrent?.();
      return { scope, canContinue: !!subject };
    };
    return readGitHistory(reader(selected), request, (name) => !protectedKindOf(name), {
      pager: this.historyPager,
      current,
    });
  }

  async changes(input: CheckoutSelection, signal?: AbortSignal) {
    return (await this.reviewedGit(input, signal)).status();
  }

  async diff(input: CheckoutSelection, path: string, revision: string, signal?: AbortSignal) {
    return (await this.reviewedGit(input, signal)).diff(targetRelative(path), revision);
  }

  async commit(input: CheckoutSelection, paths: string[], message: string, revision: string, signal?: AbortSignal) {
    this.files.assertWritable();
    return (await this.reviewedGit(input, signal)).commit(paths.map(targetRelative), message, revision, signal);
  }

  async worktrees(input: TargetSelection, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const git = targetGit(target);
    const paths = targetPath(space.os);
    const project = await gitProject(git, space.root, paths, signal);
    if (!project || paths.relative(project.root, space.root)) throw errors.invalidInput("请选择 Git 仓库的根目录");
    const worktrees = await gitWorktrees(git, project.root, paths, undefined, signal);
    this.spaces.remote(space.id, space.revision);
    return { repository: project.root, worktrees };
  }

  async openWorktree(input: TargetSelection, root: string, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const worktree = await verifyGitCheckout(
      targetGit(target),
      space.root,
      root,
      targetPath(space.os),
      undefined,
      signal,
    );
    if (targetPath(space.os).relative(worktree.root, await target.directory(space.os, worktree.root)))
      throw errors.versionConflict("目标工作树目录已变化");
    this.spaces.remote(space.id, space.revision);
    return { spaceId: space.id, spaceRevision: space.revision, worktree };
  }

  async createWorktree(input: CheckoutSelection, root: string, branch: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { space, target, cwd } = await this.checkout(input, signal);
    const paths = targetPath(space.os);
    if (
      !paths.isAbsolute(root) ||
      root.split(/[\\/]/u).includes("..") ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/u.test(branch)
    )
      throw errors.invalidInput("请选择目标机的绝对路径与有效分支");
    const git = (args: string[]) =>
      target.expect(
        [
          "git",
          "-c",
          "core.fsmonitor=false",
          "-c",
          `core.hooksPath=${space.os === "win32" ? "NUL" : "/dev/null"}`,
          "-c",
          "submodule.recurse=false",
          ...args,
        ],
        cwd,
      );
    if ((await git(["check-ref-format", "--branch", branch])).trim() !== branch)
      throw errors.invalidInput("新分支名无效");
    const directory = paths.normalize(root);
    signal?.throwIfAborted();
    this.spaces.remote(space.id, space.revision);
    await git(["worktree", "add", "-b", branch, "--", directory]);
    return this.openWorktree(input, directory, signal);
  }

  async removePreview(input: TargetSelection, root: string, signal?: AbortSignal) {
    const { git, target, space } = await this.gitContext(input, signal);
    const { worktree } = await this.openWorktree(input, root, signal);
    if (worktree.primary || targetPath(space.os).relative(space.root, worktree.root) === "")
      throw errors.invalidInput("请选择目标机的有效关联 worktree");
    root = worktree.root;
    const status = await workbenchGitStatus(async (argv) => ({ code: 0, stdout: await git(argv, root) }));
    const ignored = (await git(["ls-files", "--others", "--ignored", "--exclude-standard", "-z"], root))
      .split("\0")
      .filter(Boolean);
    const dirty = [...new Set([...status.map(({ path }) => path), ...ignored])].sort();
    const indexed = await git(
      ["diff", "--cached", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "-z"],
      root,
    );
    const upstream = await target.run(["git", "rev-parse", "--verify", "@{upstream}"], root);
    const refs = upstream.code === 0 ? ["@{upstream}..HEAD"] : ["HEAD", "--not", "--remotes"];
    const unpushed = (await git(["log", "--format=%h %s", "--max-count=101", ...refs], root))
      .split(/\r?\n/u)
      .filter(Boolean);
    const head = (await git(["rev-parse", "HEAD"], root)).trim();
    const content = await worktreeContent(target, space.os, root, dirty);
    return {
      root,
      dirty,
      unpushed,
      revision: launchHash([
        space.coreId,
        space.machineId,
        space.root,
        root,
        head,
        status,
        dirty,
        indexed,
        content,
        unpushed,
      ]),
    };
  }

  async removeWorktree(input: TargetSelection, root: string, revision: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { git, space: source } = await this.gitContext(input, signal);
    const preview = await this.removePreview(input, root, signal);
    if (preview.revision !== revision) throw errors.versionConflict(preview.revision);
    signal?.throwIfAborted();
    this.spaces.remote(source.id, source.revision);
    await git(["worktree", "remove", ...(preview.dirty.length ? ["--force"] : []), "--", preview.root]);
    return { removed: true as const };
  }
}

import path from "node:path";
import { errors } from "@huhu/contracts";
import { protectedKindOf } from "@huhu/vault";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { launchHash } from "./launch-binding.js";
import { LIMITS, runWorkspaceGit } from "./review.js";
import type { SpaceStore } from "./spaces.js";

const selection = z.strictObject({ spaceId: z.string().min(1).max(128), spaceRevision: z.int().positive() });
const filePath = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[^\p{Cc}]+$/u);
const status = z.object({
  files: z.array(z.object({ path: z.string(), state: z.string() })),
  branch: z.string(),
  revision: z.string(),
});
const read = { plugin: "homecli", scope: "read", risk: "normal", exposable: false, defaultExposed: false } as const;

export const workbenchChangeDescriptors = {
  status: defineCapabilityDescriptor({ ...read, name: "homecli.workspaces.local.changes", title: "工作区变更", description: "读取当前 Git 仓库的分支、文件范围和修订。", input: selection, output: status }),
  diff: defineCapabilityDescriptor({ ...read, name: "homecli.workspaces.local.diff", title: "预览工作区变更", description: "从当前工作区读取单个文件的有界差异。", input: selection.extend({ path: filePath }), output: z.string() }),
  commit: defineCapabilityDescriptor({
    ...read,
    scope: "execute",
    risk: "high",
    desktopOnly: true,
    name: "homecli.workspaces.local.commit",
    title: "提交工作区所选文件",
    description: "核对确认时的修订并仅提交所选文件。",
    input: selection.extend({ paths: z.array(filePath).min(1).max(LIMITS.files), message: z.string().trim().min(1).max(2048), revision: z.string().min(1).max(128) }),
    output: z.object({ commit: z.string() }),
  }),
};

type Git = (args: string[]) => ReturnType<typeof runWorkspaceGit>;
async function requireGit(git: Git, argv: string[], message: string) {
  const result = await git(argv);
  if (result.code !== 0) throw errors.invalidInput(message);
  return result.stdout;
}

async function gitStatus(git: Git, root: string) {
  const raw = await requireGit(git, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"], "无法读取工作区变更");
  const files = raw
    .split("\0")
    .filter(Boolean)
    .map((line) => ({ state: line.slice(0, 2), path: line.slice(3) }))
    .filter(({ path }) => !protectedKindOf(path));
  if (files.length > LIMITS.files) throw errors.invalidInput("仓库变更过多，无法核对完整提交范围");
  const branch = (await requireGit(git, ["branch", "--show-current"], "无法读取工作区分支")).trim();
  const head = await git(["rev-parse", "--verify", "HEAD"]);
  return { files, branch, revision: launchHash([root, head.stdout, branch, files]), hasHead: head.code === 0 };
}

export function registerWorkbenchChanges(api: HuhuApi, spaces: SpaceStore) {
  async function context({ spaceId, spaceRevision }: z.infer<typeof selection>, signal: AbortSignal) {
    const { root } = spaces.validateForLaunch(spaceId, spaceRevision);
    const git: Git = (argv) => runWorkspaceGit(root, ["-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`, ...argv], signal);
    const top = (await requireGit(git, ["rev-parse", "--show-toplevel"], "当前工作区不是 Git 仓库")).trim();
    if (path.relative(top, root)) throw errors.invalidInput("请选择 Git 仓库的根目录");
    signal.throwIfAborted();
    return { git, root };
  }

  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.status, async ({ signal }, input) => {
      const { git, root } = await context(input, signal);
      const { hasHead: _, ...output } = await gitStatus(git, root);
      return output;
    }),
  );
  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.diff, async ({ signal }, input) => {
      const { git, root } = await context(input, signal);
      const current = await gitStatus(git, root);
      const file = current.files.find(({ path }) => path === input.path);
      if (!file) throw errors.notFound("该文件已无可预览的变更");
      const base = ["--no-pager", "diff", "--no-ext-diff", "--no-textconv"];
      if (file.state === "??") {
        const diff = await git([...base, "--no-index", "--", process.platform === "win32" ? "NUL" : "/dev/null", file.path]);
        if (diff.code !== 0 && diff.code !== 1) throw errors.invalidInput("无法读取此文件差异");
        return diff.stdout.slice(0, LIMITS.filePatchBytes);
      }
      return (await requireGit(git, [...base, current.hasHead ? "HEAD" : "--cached", "--", file.path], "无法读取此文件差异")).slice(0, LIMITS.filePatchBytes);
    }),
  );
  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.commit, async ({ signal }, input) => {
      api.vault.files.assertWritable();
      const { git, root } = await context(input, signal);
      const current = await gitStatus(git, root);
      if (current.revision !== input.revision) throw errors.versionConflict(current.revision);
      const selected = [...new Set(input.paths)];
      if (selected.some((path) => !current.files.some((file) => file.path === path))) throw errors.invalidInput("请选择当前仓库中已核对的变更文件");
      const added = current.files.filter(({ state, path }) => state === "??" && selected.includes(path)).map(({ path }) => path);
      if (added.length) await requireGit(git, ["add", "--intent-to-add", "--", ...added], "无法准备所选新增文件");
      signal.throwIfAborted();
      await requireGit(git, ["commit", "--only", "-m", input.message, "--", ...selected], "提交失败，请核对 Git 身份、分支和文件状态");
      return { commit: (await requireGit(git, ["rev-parse", "HEAD"], "已执行提交，请重新核对仓库")).trim() };
    }),
  );
}

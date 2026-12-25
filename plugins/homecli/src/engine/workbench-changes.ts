import path from "node:path";
import { errors } from "@huhu/contracts";
import {
  gitHistoryEnvironment,
  GitHistoryPager,
  gitHistoryProjectScope,
  gitHistoryRequest,
  gitHistoryResponse,
  readGitHistory,
} from "@huhu/contracts/git-history";
import { protectedKindOf } from "@huhu/vault";
import { bindCapability, defineCapabilityDescriptor, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { LIMITS, runWorkspaceGit } from "./review.js";
import { verifyLocalCheckout } from "./project-worktrees.js";
import type { SpaceStore } from "./spaces.js";
import { workbenchGit, workbenchGitSummary, type WorkbenchGit } from "./workbench-git.js";

const selection = z.strictObject({
  spaceId: z.string().min(1).max(128),
  spaceRevision: z.int().positive(),
  checkoutRoot: z.string().min(1).max(4096).optional(),
});
const filePath = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[^\p{Cc}]+$/u);
export const workbenchGitSummarySchema = z
  .object({ branch: z.string(), ahead: z.int().nonnegative(), behind: z.int().nonnegative(), linked: z.boolean() })
  .nullable();
const status = z.object({
  files: z.array(z.object({ path: z.string(), state: z.string() })),
  branch: z.string(),
  revision: z.string(),
});
const read = { plugin: "homecli", scope: "read", risk: "normal", exposable: false, defaultExposed: false } as const;

export const workbenchChangeDescriptors = {
  summary: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.local.gitSummary",
    title: "读取工作区分支",
    description: "读取分支、上游差异和 worktree 类型。",
    input: selection,
    output: workbenchGitSummarySchema,
  }),
  history: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.local.gitHistory",
    title: "读取工作区提交图谱",
    description: "读取当前检出的引用、提交、父提交和文件版本。",
    input: selection.extend({ request: gitHistoryRequest }),
    output: gitHistoryResponse,
  }),
  status: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.local.changes",
    title: "工作区变更",
    description: "读取当前 Git 仓库的分支、文件范围和修订。",
    input: selection,
    output: status,
  }),
  diff: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.local.diff",
    title: "预览工作区变更",
    description: "从当前工作区读取单个文件的有界差异。",
    input: selection.extend({ path: filePath, revision: z.string().min(1).max(128) }),
    output: z.string(),
  }),
  commit: defineCapabilityDescriptor({
    ...read,
    scope: "execute",
    risk: "high",
    desktopOnly: true,
    name: "homecli.workspaces.local.commit",
    title: "提交工作区所选文件",
    description: "核对确认时的修订并仅提交所选文件。",
    input: selection.extend({
      paths: z.array(filePath).min(1).max(LIMITS.files),
      message: z.string().trim().min(1).max(2048),
      revision: z.string().min(1).max(128),
    }),
    output: z.object({ commit: z.string() }),
  }),
};

export function registerWorkbenchChanges(api: HuhuApi, spaces: SpaceStore) {
  const historyPager = new GitHistoryPager();
  async function resolveRoot(
    { spaceId, spaceRevision, checkoutRoot }: z.infer<typeof selection>,
    { caller, signal }: CapabilityContext,
  ) {
    const { root } = spaces.validateForLaunch(spaceId, spaceRevision);
    if (!checkoutRoot) return root;
    if (caller !== "desktop") throw errors.permissionDenied("请在本机桌面选择 Git 工作树");
    const selected = await verifyLocalCheckout(root, checkoutRoot, signal);
    spaces.validateForLaunch(spaceId, spaceRevision);
    return selected.root;
  }

  async function repository(input: z.infer<typeof selection>, capability: CapabilityContext, env?: NodeJS.ProcessEnv) {
    const { signal } = capability;
    const root = await resolveRoot(input, capability);
    const git: WorkbenchGit = (argv, stdin) =>
      runWorkspaceGit(
        root,
        ["-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`, ...argv],
        signal,
        stdin,
        env,
      );
    const top = await git(["rev-parse", "--show-toplevel"]);
    if (top.code !== 0 || path.relative(top.stdout.trim(), root)) throw errors.invalidInput("请选择 Git 仓库的根目录");
    signal.throwIfAborted();
    return { git, root };
  }

  async function context(input: z.infer<typeof selection>, capability: CapabilityContext) {
    const { git, root } = await repository(input, capability);
    return workbenchGit(git, [root], (name) => !protectedKindOf(name));
  }

  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.summary, async (capability, input) => {
      const root = await resolveRoot(input, capability);
      return workbenchGitSummary((argv) => runWorkspaceGit(root, argv, capability.signal));
    }),
  );
  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.history, async (capability, input) => {
      const { git } = await repository(input, capability, gitHistoryEnvironment);
      const current = async () => {
        capability.signal.throwIfAborted();
        capability.assertCapabilityCurrent?.();
        const selected = await repository(input, capability, gitHistoryEnvironment);
        const scope = await gitHistoryProjectScope(selected.git, [
          "homecli-local",
          capability.caller,
          capability.subject ?? capability.requestId,
          input.spaceId,
          input.spaceRevision,
          selected.root,
        ]);
        capability.signal.throwIfAborted();
        capability.assertCapabilityCurrent?.();
        return { scope, canContinue: !!capability.subject };
      };
      return readGitHistory(git, input.request, (name) => !protectedKindOf(name), { pager: historyPager, current });
    }),
  );
  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.status, async (capability, input) =>
      (await context(input, capability)).status(),
    ),
  );
  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.diff, async (capability, input) =>
      (await context(input, capability)).diff(input.path, input.revision),
    ),
  );
  api.defineCapability(
    bindCapability(workbenchChangeDescriptors.commit, async (capability, input) => {
      api.vault.files.assertWritable();
      return (await context(input, capability)).commit(input.paths, input.message, input.revision, capability.signal);
    }),
  );
}

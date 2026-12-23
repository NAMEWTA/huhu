import { errors } from "@huhu/contracts";
import { gitHistoryRequest, gitHistoryResponse } from "@huhu/contracts/git-history";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { machineTerminalId, machineTerminalView, targetPaneTerminal } from "../shared/machines.js";
import { SpaceSchema } from "../shared/space.js";
import { RegisteredSpaceSchema, WorktreeListingSchema, WorktreeLocationSchema } from "./project-worktrees.js";
import {
  LaunchArgumentsSchema,
  LaunchDisplayNameSchema,
  ManagedLaunchReceiptSchema,
  SpaceLayoutSchema,
  WorkspaceTargetSchema,
  WorkspaceViewSchema,
} from "../shared/workspace-layout.js";
import { TargetProvider, type TargetWorkspaces } from "./target-workspaces.js";

import { workbenchGitSummarySchema } from "./workbench-changes.js";
import {
  closeInput,
  closePreview,
  closePreviewOutput,
  placementInput,
  workspaceCloseOutput,
} from "./workspace-layout.js";

const base = { plugin: "homecli", exposable: false, defaultExposed: false, desktopOnly: true } as const;
const read = { ...base, scope: "read", risk: "normal" } as const;
const write = { ...base, scope: "execute", risk: "high" } as const;
const path = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[^\p{Cc}]+$/u);
const identifier = z.string().min(1).max(128);
const selection = z.strictObject({ spaceId: identifier, spaceRevision: z.int().positive() });
const layoutBasis = selection.extend({ baseVersion: z.int().nonnegative() });
const checkoutSelection = selection.extend({ checkoutRoot: path.optional() });
const gitChange = z.object({ path: z.string(), state: z.string() });
const terminalContext = machineTerminalView.extend({ cwd: z.string().optional(), generation: z.string() });
const removePreview = z.object({
  root: z.string(),
  dirty: z.array(z.string()),
  unpushed: z.array(z.string()),
  revision: z.string(),
});
const file = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string() }),
  z.object({ kind: z.literal("unsupported"), reason: z.enum(["size", "encoding"]) }),
]);

export const targetWorkspaceDescriptors = {
  list: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.list",
    title: "目标工作区",
    description: "列出已保存的 HC 工作区。",
    input: z.strictObject({ machineId: identifier.optional() }),
    output: z.array(SpaceSchema),
  }),
  save: defineCapabilityDescriptor({
    ...write,
    name: "homecli.workspaces.save",
    title: "绑定目标工作区",
    description: "在选定机器核对目录并保存绑定。",
    input: z.strictObject({
      id: identifier.optional(),
      revision: z.int().positive().optional(),
      name: z.string().trim().min(1).max(128),
      directory: path,
      machineId: identifier,
    }),
    output: RegisteredSpaceSchema,
  }),
  delete: defineCapabilityDescriptor({
    ...write,
    name: "homecli.workspaces.delete",
    title: "删除目标 Space 配置",
    description: "核对目标机的会话状态后移除此 Space 配置。",
    input: selection,
    output: z.object({ ok: z.literal(true) }),
  }),
  cli: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.cli",
    title: "探测目标 CLI",
    description: "读取选定机器的 CLI 路径。",
    input: checkoutSelection,
    output: z.array(z.object({ provider: TargetProvider, path: z.string().nullable() })),
  }),
  launch: defineCapabilityDescriptor({
    ...write,
    name: "homecli.workspaces.launch",
    idempotency: "handler",
    title: "在目标工作区启动",
    description: "在目标工作区放置 Shell 或已探测的 Agent。",
    input: layoutBasis
      .extend({
        checkoutRoot: path.optional(),
        id: machineTerminalId,
        provider: z.enum([...TargetProvider.options, "template"]),
        name: LaunchDisplayNameSchema.optional(),
        template: identifier.optional(),
        target: WorkspaceTargetSchema,
        options: z
          .strictObject({
            model: z.string().max(128).optional(),
            effort: z.string().max(32).optional(),
            fast: z.boolean().optional(),
            prompt: z.string().max(16_384).optional(),
            args: LaunchArgumentsSchema.optional(),
          })
          .optional(),
      })
      .refine(({ provider, template }) => (provider === "template") === Boolean(template), "请选择 HC 模板"),
    output: z.object({
      terminal: machineTerminalView,
      receipt: ManagedLaunchReceiptSchema,
      workspace: WorkspaceViewSchema,
      live: z.boolean(),
    }),
  }),
  layout: defineCapabilityDescriptor({
    ...read,
    name: "homecli.layout.get",
    title: "读取目标布局",
    description: "读取当前 Core 的布局或已接受的断线快照。",
    input: selection,
    output: WorkspaceViewSchema,
  }),
  saveLayout: defineCapabilityDescriptor({
    ...write,
    name: "homecli.layout.save",
    title: "保存目标布局",
    description: "使用 Core document 的 revision 比较并保存。",
    input: layoutBasis.extend({ layout: SpaceLayoutSchema }),
    output: WorkspaceViewSchema,
  }),
  previewClose: defineCapabilityDescriptor({
    ...read,
    name: "homecli.layout.closePreview",
    title: "预览目标分栏关闭",
    description: "读取所选分栏与子终端的关闭后果。",
    input: closePreview.extend(selection.shape),
    output: closePreviewOutput,
  }),
  close: defineCapabilityDescriptor({
    ...write,
    name: "homecli.layout.close",
    title: "关闭目标分栏",
    description: "核对目标进程和控制权，确认终态后仅移除对应分栏。",
    input: closeInput.extend(selection.shape),
    output: workspaceCloseOutput,
  }),
  terminals: defineCapabilityDescriptor({
    ...read,
    name: "homecli.layout.terminals",
    title: "读取目标分栏状态",
    description: "核对布局内终端和需要处理的状态。",
    input: selection,
    output: z.strictObject({ ready: z.boolean(), terminals: z.array(targetPaneTerminal) }),
  }),
  paneAction: defineCapabilityDescriptor({
    ...write,
    name: "homecli.layout.paneAction",
    title: "操作目标分栏终端",
    description: "核对原进程的输入控制权后重命名分栏或中断程序。",
    input: selection.extend({
      sessionId: machineTerminalId,
      controlId: identifier,
      operation: z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("interrupt") }),
        z.strictObject({ kind: z.literal("rename"), name: z.string().trim().min(1).max(128) }),
      ]),
    }),
    output: z.object({ ok: z.literal(true) }),
  }),
  parked: defineCapabilityDescriptor({
    ...read,
    name: "homecli.layout.parked",
    title: "读取已收起的目标终端",
    description: "核对同一目标工作区内可放回的原进程。",
    input: selection,
    output: z.array(terminalContext),
  }),
  place: defineCapabilityDescriptor({
    ...write,
    name: "homecli.layout.place",
    title: "打开目标会话标签",
    description: "复用已核验的远端进程和控制权更新布局。",
    input: placementInput.extend({ ...selection.shape, sessionId: machineTerminalId }),
    output: WorkspaceViewSchema,
  }),
  files: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.files",
    title: "读取目标文件目录",
    description: "从选定机器列出工作目录。",
    input: checkoutSelection.extend({ directory: path.or(z.literal("")) }),
    output: z.object({
      directory: z.string(),
      entries: z.array(z.object({ path: z.string(), name: z.string(), directory: z.boolean() })),
      truncated: z.boolean(),
    }),
  }),
  file: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.file",
    title: "预览目标文件",
    description: "用 HC 的 file.read 预览有界文本。",
    input: checkoutSelection.extend({ path }),
    output: file,
  }),
  summary: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.gitSummary",
    title: "读取目标分支",
    description: "读取目标机的分支、上游差异和 worktree 类型。",
    input: checkoutSelection,
    output: workbenchGitSummarySchema,
  }),
  history: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.gitHistory",
    title: "读取目标提交图谱",
    description: "读取选定机器检出的引用、提交、父提交和文件版本。",
    input: checkoutSelection.extend({ request: gitHistoryRequest }),
    output: gitHistoryResponse,
  }),
  changes: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.changes",
    title: "读取目标 Git 变更",
    description: "读取选定仓库的变更、分支和当前修订。",
    input: checkoutSelection,
    output: z.object({ files: z.array(gitChange), branch: z.string(), revision: z.string() }),
  }),
  diff: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.diff",
    title: "读取目标 Git 差异",
    description: "读取选定仓库中单个文件的差异。",
    input: checkoutSelection.extend({ path, revision: identifier }),
    output: z.string(),
  }),
  commit: defineCapabilityDescriptor({
    ...write,
    name: "homecli.workspaces.commit",
    title: "提交所选文件",
    description: "在原目标仓库仅提交已选择的文件。",
    input: checkoutSelection.extend({
      paths: z.array(path).min(1).max(500),
      message: z.string().trim().min(1).max(2048),
      revision: z.string(),
    }),
    output: z.object({ commit: z.string() }),
  }),
  worktrees: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.worktrees",
    title: "列出目标 worktree",
    description: "从选定仓库读取 worktree。",
    input: selection,
    output: WorktreeListingSchema,
  }),
  openTree: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.worktree.open",
    title: "打开目标 worktree",
    description: "核实并返回原 Space 中的工作树位置。",
    input: selection.extend({ root: path }),
    output: WorktreeLocationSchema,
  }),
  createTree: defineCapabilityDescriptor({
    ...write,
    name: "homecli.workspaces.worktree.create",
    title: "创建目标 worktree",
    description: "在选定仓库内创建分支和 worktree。",
    input: checkoutSelection.extend({ root: path, branch: z.string().min(1).max(128) }),
    output: WorktreeLocationSchema,
  }),
  previewRemove: defineCapabilityDescriptor({
    ...read,
    name: "homecli.workspaces.worktree.previewRemove",
    title: "核对 worktree 移除影响",
    description: "列出原目标的未提交和未推送内容。",
    input: selection.extend({ root: path }),
    output: removePreview,
  }),
  removeTree: defineCapabilityDescriptor({
    ...write,
    name: "homecli.workspaces.worktree.remove",
    title: "移除目标 worktree",
    description: "核对确认时的修订和影响并移除关联 worktree。",
    input: selection.extend({ root: path, revision: z.string() }),
    output: z.object({ removed: z.literal(true) }),
  }),
};

export function registerTargetWorkspaces(
  api: HuhuApi,
  workspaces: TargetWorkspaces,
  options: {
    worktreesChanged?(): void;
    hasActiveSpace?(spaceId: string, signal: AbortSignal): Promise<boolean>;
  } = {},
) {
  const d = targetWorkspaceDescriptors;
  api.defineCapability(bindCapability(d.list, (_c, input) => workspaces.list(input.machineId)));
  api.defineCapability(
    bindCapability(d.save, ({ signal }, { id, revision, ...input }) =>
      workspaces.save({ ...input, ...(id && { id }), ...(revision !== undefined && { revision }) }, signal),
    ),
  );
  api.defineCapability(
    bindCapability(d.delete, async ({ signal }, input) => {
      if (await options.hasActiveSpace?.(input.spaceId, signal))
        throw errors.invalidInput("这个 Space 还有运行中或待核实的会话，请先核对再删除");
      return workspaces.delete(input, signal);
    }),
  );
  api.defineCapability(bindCapability(d.cli, ({ signal }, input) => workspaces.cli(input, signal)));
  api.defineCapability(bindCapability(d.launch, ({ signal }, input) => workspaces.launch(input, signal)));
  api.defineCapability(bindCapability(d.layout, ({ signal }, input) => workspaces.layout(input, signal)));
  api.defineCapability(
    bindCapability(d.saveLayout, ({ signal }, input) =>
      workspaces.writeLayout(input, input.baseVersion, input.layout, signal),
    ),
  );
  api.defineCapability(bindCapability(d.previewClose, ({ signal }, input) => workspaces.previewClose(input, signal)));
  api.defineCapability(bindCapability(d.close, ({ signal }, input) => workspaces.close(input, signal)));
  api.defineCapability(bindCapability(d.terminals, ({ signal }, input) => workspaces.terminals(input, signal)));
  api.defineCapability(bindCapability(d.paneAction, ({ signal }, input) => workspaces.paneAction(input, signal)));
  api.defineCapability(bindCapability(d.parked, ({ signal }, input) => workspaces.parked(input, signal)));
  api.defineCapability(bindCapability(d.place, ({ signal }, input) => workspaces.place(input, signal)));
  api.defineCapability(
    bindCapability(d.files, ({ signal }, input) => workspaces.filesList(input, input.directory, signal)),
  );
  api.defineCapability(bindCapability(d.file, ({ signal }, input) => workspaces.file(input, input.path, signal)));
  api.defineCapability(bindCapability(d.summary, ({ signal }, input) => workspaces.gitSummary(input, signal)));
  api.defineCapability(
    bindCapability(d.history, ({ signal }, input) => workspaces.gitHistory(input, input.request, signal)),
  );
  api.defineCapability(bindCapability(d.changes, ({ signal }, input) => workspaces.changes(input, signal)));
  api.defineCapability(
    bindCapability(d.diff, ({ signal }, input) => workspaces.diff(input, input.path, input.revision, signal)),
  );
  api.defineCapability(
    bindCapability(d.commit, ({ signal }, input) =>
      workspaces.commit(input, input.paths, input.message, input.revision, signal),
    ),
  );
  api.defineCapability(bindCapability(d.worktrees, ({ signal }, input) => workspaces.worktrees(input, signal)));
  api.defineCapability(
    bindCapability(d.openTree, ({ signal }, input) => workspaces.openWorktree(input, input.root, signal)),
  );
  api.defineCapability(
    bindCapability(d.createTree, async ({ signal }, input) => {
      const result = await workspaces.createWorktree(input, input.root, input.branch, signal);
      options.worktreesChanged?.();
      return result;
    }),
  );
  api.defineCapability(
    bindCapability(d.previewRemove, ({ signal }, input) => workspaces.removePreview(input, input.root, signal)),
  );
  api.defineCapability(
    bindCapability(d.removeTree, async ({ signal }, input) => {
      const result = await workspaces.removeWorktree(input, input.root, input.revision, signal);
      options.worktreesChanged?.();
      return result;
    }),
  );
}

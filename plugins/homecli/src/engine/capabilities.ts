import { agentIds } from "../shared/catalog.js";
import { defineCapabilityDescriptor, durableExternal } from "@huhu/kernel";
import { z } from "zod";
import { AgentSettingsEntry, AgentSettingsFile } from "../shared/settings.js";
import { SpaceSchema } from "../shared/space.js";
import { RegisteredSpaceSchema } from "./project-worktrees.js";
import {
  LaunchArgumentsSchema,
  LaunchDisplayNameSchema,
  WorkspaceLaunchViewSchema,
  WorkspaceTargetSchema,
} from "../shared/workspace-layout.js";
import { agentEnvironmentDescriptors } from "./launch-environment.js";
import { publicAgentTool } from "./tool-access.js";
import { agentWorkspaceFileDescriptors } from "./workspace-files.js";
import { agentWorkspaceLayoutDescriptors } from "./workspace-layout.js";
import { workbenchAgentDescriptors } from "./workbench-agents.js";
import { workbenchChangeDescriptors } from "./workbench-changes.js";
import { workbenchTemplateDescriptors } from "./workbench-templates.js";
import { workbenchTransferDescriptor } from "./workbench-transfer.js";
import { agentWorkspaceWorktreeDescriptors } from "./workspace-worktrees.js";
import { targetWorkspaceDescriptors } from "./target-workspace-capabilities.js";
import { nativeHistoryDescriptors } from "./history/history-capabilities.js";
import { hostPreparationTimeoutMs, runtimeDescriptors } from "./host-runtime-capabilities.js";
import { machineDescriptors } from "./machine-capabilities.js";

const DetectOut = z.object({
  id: z.string(),
  displayName: z.string(),
  installed: z.boolean(),
  skipped: z.literal(true).optional(),
  path: z.string().optional(),
  version: z.string().optional(),
  via: z.enum(["path", "installDir", "override"]).optional(),
  headless: z.boolean(),
  detectedAt: z.string(),
  models: z
    .array(z.object({ id: z.string(), label: z.string(), efforts: z.array(z.string()), fast: z.boolean() }))
    .optional(),
});
const SettingsOut = z.object({
  settings: AgentSettingsFile,
  warning: z.string().optional(),
});
const LaunchTarget = z.object({
  spaceId: z.string(),
  spaceRevision: z.number(),
  provider: z.enum([...agentIds, "shell"]),
  model: z.string().optional(),
  effort: z.string().optional(),
  fast: z.boolean().optional(),
  prompt: z.string().optional(),
  cwd: z.string().optional(),
  /** 终端命令（automations 的 terminal 动作）：provider 必须是 shell；解释规则来自 shell。 */
  command: z.string().min(1).max(4000).optional(),
  shell: z.enum(["default", "bash", "zsh", "sh", "powershell", "cmd"]).optional(),
});
const SessionLaunchInput = LaunchTarget.extend({ requestId: z.string().min(8) }).strict();
export const ShellLaunchInput = SessionLaunchInput.extend({ provider: z.literal("shell") });
const EnvironmentSelection = z.strictObject({ id: z.uuidv4(), revision: z.uuidv4() });
const optionalEnvironment = { environment: EnvironmentSelection.optional() };
const InteractiveTarget = LaunchTarget.omit({ command: true, shell: true }).extend({
  checkoutRoot: z.string().min(1).max(4096).optional(),
});
const WorkspaceProgram = InteractiveTarget.extend({
  name: LaunchDisplayNameSchema.optional(),
  args: LaunchArgumentsSchema.optional(),
});
const WorkspaceLaunch = WorkspaceProgram.extend({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{8,110}$/),
  baseVersion: z.int().nonnegative(),
  target: WorkspaceTargetSchema,
}).strict();
const SessionPreview = z.object({
  machineId: z.string(),
  cwd: z.string(),
  command: z.string().nullable(),
  argv: z.array(z.string()),
});
const Session = z.object({
  id: z.string(),
  spaceId: z.string(),
  provider: z.string(),
  model: z.string().nullable(),
  state: z.string(),
  requestId: z.string(),
  terminalId: z.string().nullable(),
  name: z.string(),
  cwd: z.string(),
  createdAt: z.string(),
  nativeSessionId: z.string().optional(),
  exitCode: z.number().nullable().optional(),
  exitedAt: z.string().optional(),
  error: z.string().optional(),
  command: z.string().optional(),
  revision: z.string().optional(),
  generation: z.string().optional(),
  controlled: z.boolean().optional(),
  taskRun: z.strictObject({ taskId: z.string(), runId: z.string() }).optional(),
  spaceRevision: z.number().optional(),
  waiting: z
    .object({
      n: z.number(),
      active: z.boolean(),
      expired: z.boolean().optional(),
      kind: z.string().nullable(),
      msg: z.string().nullable(),
      app: z.string().nullable(),
      since: z.string(),
      taskId: z.string().optional(),
      taskRun: z.object({ taskId: z.string(), runId: z.string() }).optional(),
      handled: z.number().optional(),
    })
    .optional(),
});
const Id = z.object({ id: z.string() });
const Ok = z.object({ ok: z.literal(true) });
export const SessionSelection = z.object({
  spaceId: z.string().optional(),
  spaceRevision: z.int().positive().optional(),
  generation: z.string().optional(),
  expectedRevision: z.string().optional(),
});
const CoreStatus = z.object({
  state: z.string(),
  version: z.string().nullable(),
  coreId: z.string().optional(),
  pid: z.int().positive().optional(),
  error: z.string().optional(),
});
const HistoryProvider = z.enum(agentIds);
export const HistoryScope = z.object({
  spaceId: z.string(),
  allSpaces: z.boolean().default(false),
  checkoutRoot: z.string().min(1).max(4096).optional(),
});
export const HistoryReference = HistoryScope.extend({
  provider: HistoryProvider,
  nativeSessionId: z.string(),
  historyId: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  historyRevision: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});
const Entry = z.object({
  provider: HistoryProvider,
  historyId: z.string(),
  revision: z.string(),
  nativeSessionId: z.string(),
  cwd: z.string(),
  title: z.string(),
  partial: z.boolean().optional(),
  updatedAt: z.string(),
  active: z.boolean(),
  possiblyActive: z.boolean(),
  pinned: z.boolean(),
  canResume: z.boolean(),
  canFork: z.boolean(),
  resumeBlocked: z.string().nullable(),
  forkBlocked: z.string().nullable(),
});
export const HistoryLaunchInput = HistoryReference.required({ historyId: true, historyRevision: true }).extend({
  spaceRevision: z.number(),
  requestId: z.string(),
  action: z.enum(["resume", "fork"]).default("resume"),
});
const Line = z.object({
  kind: z.enum(["ctx", "add", "del"]),
  oldLine: z.number().nullable(),
  newLine: z.number().nullable(),
  text: z.string(),
  noNewline: z.boolean().optional(),
});
const Hunk = z.object({
  header: z.string(),
  oldStart: z.number(),
  oldLines: z.number(),
  newStart: z.number(),
  newLines: z.number(),
  lines: z.array(Line),
});
const ReviewFile = z.object({
  path: z.string(),
  oldPath: z.string().nullable(),
  status: z.enum(["added", "modified", "deleted", "renamed", "untracked"]),
  binary: z.boolean(),
  additions: z.number(),
  deletions: z.number(),
  tooLarge: z.boolean(),
  hunks: z.array(Hunk),
});
const Comment = z.object({
  id: z.string(),
  path: z.string(),
  side: z.enum(["old", "new"]),
  line: z.number(),
  text: z.string(),
  createdAt: z.string(),
  sentAt: z.string().nullable(),
  sending: z.boolean().optional(),
});
const SessionId = SessionSelection.extend({ sessionId: z.string() });

export const mainAgentDescriptors = {
  spacesList: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.local.list",
    scope: "read",
    risk: "normal",
    title: "列出 Space",
    description: "查看本机 Vault 的 Space 与目录绑定。",
    input: z.object({}),
    output: z.array(SpaceSchema),
  }),
  spacesSave: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.local.save",
    scope: "write",
    risk: "high",
    title: "保存 Space",
    description: "在获准的工作目录创建或更新 Space。",
    ...durableExternal,
    input: z.object({
      id: z.string().optional(),
      name: z.string(),
      root: z.string(),
      expectedRevision: z.number().optional(),
    }),
    output: RegisteredSpaceSchema,
  }),
  dispatchWriteApproval: defineCapabilityDescriptor({
    plugin: "homecli",
    exposable: false,
    defaultExposed: false,
    name: "homecli.workspaces.local.dispatchWriteApproval",
    scope: "write",
    risk: "high",
    title: "批准 Space 的受控写入",
    description: "本机桌面为指定 Space 版本授予或撤回 Codex 写入及命令权限。",
    input: z.strictObject({ id: z.string(), expectedRevision: z.int().positive(), allowed: z.boolean() }),
    output: z.object({ allowed: z.boolean() }),
  }),
  spacesDelete: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.local.delete",
    scope: "write",
    risk: "high",
    title: "删除 Space",
    description: "移除没有活动会话的 Space 记录。",
    ...durableExternal,
    input: Id.extend({ expectedRevision: z.int().positive().optional() }),
    output: z.object({ ok: z.literal(true) }),
  }),
  spaceVisibility: defineCapabilityDescriptor({
    plugin: "homecli",
    name: "homecli.workspaces.visibility",
    title: "设置 Space 可见性",
    description: "隐藏或恢复当前 Vault 的 Space。",
    scope: "write",
    risk: "normal",
    exposable: false,
    defaultExposed: false,
    input: z.strictObject({ id: z.string(), revision: z.int().positive(), hidden: z.boolean() }),
    output: SpaceSchema,
  }),
  catalogDetect: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.runtime.catalog.detect",
    scope: "read",
    risk: "high",
    title: "读取 Agent CLI 检测快照",
    description: "读取本机已缓存的 Agent CLI 可用性。外部工具只获得可用性摘要。",
    input: z.strictObject({}),
    output: z.array(DetectOut),
  }),
  catalogRefresh: defineCapabilityDescriptor({
    ...publicAgentTool,
    exposable: false,
    name: "homecli.runtime.catalog.refresh",
    scope: "execute",
    risk: "high",
    title: "刷新 Agent CLI 检测",
    description: "由工作台主动检查已启用的 Agent CLI 及版本。",
    timeoutMs: 10_000,
    input: z.strictObject({}),
    output: z.array(DetectOut),
  }),
  settingsGet: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.runtime.settings.get",
    scope: "read",
    risk: "high",
    title: "读取 Agent 设置",
    description: "查看 homecli 配置。",
    input: z.object({}),
    output: SettingsOut,
  }),
  settingsUpdate: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.runtime.settings.update",
    scope: "admin",
    risk: "high",
    title: "更新 Agent 设置",
    description: "按版本更新 homecli 设置。",
    ...durableExternal,
    input: z.object({
      expectedRevision: z.number(),
      defaultAgent: z.enum(agentIds).nullable(),
      agents: z.record(z.string(), AgentSettingsEntry),
    }),
    output: SettingsOut.shape.settings,
  }),
  launchResolve: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.resolveLaunch",
    scope: "read",
    risk: "high",
    title: "预览启动命令",
    description: "根据目录与现有设置计算启动参数。",
    input: z.object({
      session: LaunchTarget.optional(),
      agentId: z.string().optional(),
      mode: z.enum(["interactive", "headless"]).optional(),
      model: z.string().optional(),
      effort: z.string().optional(),
      fast: z.boolean().optional(),
      prompt: z.string().optional(),
      sessionId: z.string().optional(),
      resume: z.string().optional(),
      draft: AgentSettingsEntry.optional(),
      preview: z.boolean().optional(),
    }),
    output: z.union([
      SessionPreview,
      z.object({
        command: z.string(),
        argv: z.array(z.string()),
        env: z.record(z.string(), z.string()),
        stdin: z.string().optional(),
        warnings: z.array(z.string()),
        unsupported: z.literal("headless").optional(),
      }),
    ]),
  }),
  sessionsRecover: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.recover",
    scope: "write",
    risk: "normal",
    title: "核对 Agent 启动",
    description: "读取 Core 中原请求的结果并更新会话。",
    idempotency: "handler",
    input: Id.extend({ ...SessionSelection.shape, requestId: z.string().optional() }).strict(),
    output: Session,
  }),
  sessionsLaunch: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.launch",
    scope: "execute",
    risk: "high",
    title: "启动 Agent 会话",
    description: "在选定的 Space 中启动会话，按请求标识核对结果。",
    timeoutMs: hostPreparationTimeoutMs,
    idempotency: "handler",
    input: SessionLaunchInput.extend(optionalEnvironment),
    output: Session,
  }),
  workspaceLaunch: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.launchInWorkspace",
    scope: "execute",
    risk: "high",
    title: "在工作区启动会话",
    description: "将会话附加到选定的工作区分栏。",
    timeoutMs: hostPreparationTimeoutMs,
    idempotency: "handler",
    input: WorkspaceLaunch.extend(optionalEnvironment),
    output: WorkspaceLaunchViewSchema,
  }),
  sessionsOutput: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.output",
    scope: "read",
    risk: "high",
    title: "读取会话输出",
    description: "读取已核实的原终端输出。",
    input: Id.extend({ ...SessionSelection.shape, lines: z.number().int().min(1).max(2000).optional() }),
    output: z.object({ text: z.string(), complete: z.boolean() }),
  }),
  sessionsList: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.list",
    scope: "read",
    risk: "normal",
    title: "列出 Agent 会话",
    description: "查看当前 Vault 和机器的会话记录。",
    input: z.object({ spaceId: z.string().optional() }),
    output: z.array(Session),
  }),
  sessionsInterrupt: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.interrupt",
    scope: "execute",
    risk: "high",
    title: "中断 Agent 会话",
    description: "中断仍绑定到原进程的会话。",
    ...durableExternal,
    input: Id.extend({ ...SessionSelection.shape, controlId: z.string().uuid().optional() }),
    output: Ok,
  }),
  sessionsKill: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.kill",
    scope: "execute",
    risk: "high",
    title: "结束 Agent 会话",
    description: "结束仍绑定到原进程的会话。",
    ...durableExternal,
    input: Id.extend(SessionSelection.shape),
    output: Ok,
  }),
  sessionsRename: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.sessions.rename",
    scope: "write",
    risk: "normal",
    title: "重命名 Agent 会话",
    description: "按版本修改会话显示名。",
    ...durableExternal,
    input: Id.extend({ ...SessionSelection.shape, name: z.string() }),
    output: Session,
  }),
  coreStatus: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.runtime.coreStatus",
    scope: "read",
    risk: "normal",
    title: "读取 Core 状态",
    description: "查看本机 Vault 的 Core 状态。",
    input: z.object({}),
    output: CoreStatus,
  }),
  coreRestart: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.runtime.coreRestart",
    scope: "admin",
    risk: "high",
    title: "重启 Core",
    description: "重启当前 Vault 的受管 Core。",
    ...durableExternal,
    input: z.object({ expectedCoreId: z.string().nullable().optional(), expectedPid: z.int().positive().optional() }),
    output: CoreStatus,
  }),
  historyList: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.history.local.list",
    scope: "read",
    risk: "high",
    title: "列出 Agent 历史",
    description: "按已绑定的 Space 查询本机 Agent 历史。",
    input: HistoryScope.extend({
      provider: HistoryProvider.optional(),
      query: z.string().trim().max(256).default(""),
      filter: z.enum(["all", "active", "resumable"]).default("all"),
      offset: z.number().int().min(0).default(0),
      limit: z.number().int().min(1).max(500).default(100),
    }),
    output: z.object({
      entries: z.array(Entry),
      skipped: z.number(),
      total: z.number(),
      nextOffset: z.number().nullable(),
      limitedProviders: z.array(HistoryProvider),
    }),
  }),
  historyRead: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.history.local.read",
    scope: "read",
    risk: "high",
    title: "读取 Agent 历史",
    description: "读取已选原生会话的历史正文。",
    input: HistoryReference,
    output: z.object({
      messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string(), at: z.string().nullable() })),
      truncated: z.boolean(),
    }),
  }),
  historyPin: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.history.local.pin",
    scope: "write",
    risk: "normal",
    title: "固定 Agent 历史",
    description: "在 Huhu 中更新历史会话的固定状态。",
    ...durableExternal,
    input: HistoryReference.extend({ pinned: z.boolean() }),
    output: z.object({ pinned: z.boolean() }),
  }),
  historyResume: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.history.resume",
    scope: "execute",
    risk: "high",
    title: "恢复 Agent 历史会话",
    description: "在选定 Space 启动指定版本的原生历史。",
    idempotency: "handler",
    timeoutMs: 60_000,
    input: HistoryLaunchInput,
    output: Session,
  }),
  historyWorkspaceLaunch: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.history.workspaceLaunch",
    scope: "execute",
    risk: "high",
    title: "在工作区恢复历史会话",
    description: "在选定分栏启动指定版本的原生历史。",
    idempotency: "handler",
    timeoutMs: 60_000,
    input: HistoryLaunchInput.extend({ target: WorkspaceTargetSchema, baseVersion: z.int().nonnegative() }),
    output: WorkspaceLaunchViewSchema,
  }),
  historyLocate: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.history.locate",
    scope: "read",
    risk: "normal",
    title: "定位历史会话",
    description: "查看已核实的会话及其原分栏。",
    input: HistoryReference,
    output: z.object({
      spaceId: z.string(),
      sessionId: z.string(),
      terminalId: z.string(),
      generation: z.string(),
      tab: z.string().nullable(),
      leaf: z.string().nullable(),
    }),
  }),
  reviewDiff: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.review.diff",
    scope: "read",
    risk: "high",
    title: "读取变更审查快照",
    description: "查看工作台最近读取的 Git 变更。",
    timeoutMs: 60_000,
    input: z.object({
      spaceId: z.string(),
      spaceRevision: z.int().positive().optional(),
      checkoutRoot: z.string().min(1).max(4096).optional(),
    }),
    output: z.object({
      isRepo: z.boolean(),
      hasHead: z.boolean(),
      truncated: z.boolean(),
      files: z.array(ReviewFile),
      observedAt: z.string().optional(),
      diffRevision: z.string().optional(),
    }),
  }),
  reviewComments: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.review.comments",
    scope: "read",
    risk: "high",
    title: "查看审查意见",
    description: "查看原会话上的审查记录。",
    input: SessionId,
    output: z.array(Comment),
  }),
  reviewCommentAdd: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.review.comment.add",
    scope: "write",
    risk: "normal",
    title: "添加审查意见",
    description: "在选定会话的文件和行上添加意见。",
    ...durableExternal,
    input: SessionId.extend({
      path: z.string(),
      side: z.enum(["old", "new"]),
      line: z.number().int(),
      text: z.string(),
      diffRevision: z.string().optional(),
    }),
    output: Comment.partial({ text: true }),
  }),
  reviewCommentDelete: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.review.comment.delete",
    scope: "write",
    risk: "high",
    title: "删除审查意见",
    description: "移除选定会话的指定意见。",
    ...durableExternal,
    input: SessionId.extend({ commentId: z.string() }),
    output: z.object({ ok: z.literal(true) }),
  }),
  reviewSend: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.workspaces.review.send",
    scope: "execute",
    risk: "high",
    title: "发送审查意见",
    description: "向原会话提交已选的审查意见。",
    ...durableExternal,
    timeoutMs: 90_000,
    input: SessionId.extend({
      commentIds: z.array(z.string()).optional(),
      dryRun: z.boolean().default(false),
      controlId: z.uuid().optional(),
    }),
    output: z.object({ sent: z.number(), text: z.string().optional() }),
  }),
};

export const agentToolDescriptors = [
  ...Object.values(mainAgentDescriptors),
  ...Object.values(agentEnvironmentDescriptors),
  ...Object.values(agentWorkspaceLayoutDescriptors),
  ...Object.values(agentWorkspaceFileDescriptors),
  ...Object.values(agentWorkspaceWorktreeDescriptors),
  ...Object.values(workbenchAgentDescriptors),
  ...Object.values(workbenchChangeDescriptors),
  ...workbenchTemplateDescriptors,
  workbenchTransferDescriptor,
  ...Object.values(machineDescriptors),
  ...Object.values(runtimeDescriptors),
  ...Object.values(targetWorkspaceDescriptors),
  ...Object.values(nativeHistoryDescriptors),
];

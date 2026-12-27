/**
 * 智能体目录：纯数据，界面与引擎共用。新增智能体只需在 AGENT_CATALOG 里加一项。
 * 数值来源：Orca（MIT, Copyright 2026 Lovecast Inc.）src/shared/agent-launch 与 homecli-session，
 * 与本机 CLI（claude 2.1.323、codex 0.167.2）的 --help 核对过；不一致处以本机为准。
 */

/** 参数模板：{v} 选项值，{id} 会话 id，{uuid} 新会话 id。 */
export type ArgTemplate = string[];

export interface ModelOption {
  id: string;
  label: string;
  /** 空数组表示该模型不支持 effort。 */
  efforts: string[];
  /** 该模型是否支持 fast。 */
  fast: boolean;
}

/** 用户参数里出现这些写法，就视为与对应的启动选项冲突（以用户参数为准）。 */
export interface ConflictFlag {
  /** flag：整项相等；flag=：前缀（如 "--model="）；config：`-c`/`--config` 后一项以 key= 开头（也匹配 `--config=key=…`）。 */
  match: "flag" | "flag=" | "config";
  value: string;
}
export interface OptionArgs {
  argv: ArgTemplate;
  conflicts: ConflictFlag[];
}

export const agentIds = ["claude", "codex", "pi", "agy"] as const;
export type AgentId = (typeof agentIds)[number];
export const AGY_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

export interface AgentCatalogEntry {
  id: AgentId;
  displayName: string;
  /** 设置页的“文档”链接。 */
  homepage: string;
  detect: { command: string; versionArgs: string[] };
  launch: { command: string };
  /** 默认参数，即“完全访问”。 */
  fullAccessArgs: string[];
  options: { models?: ModelOption[]; model?: OptionArgs; effort?: OptionArgs; fast?: OptionArgs };
  interactive: {
    prompt: "positional" | "none" | ArgTemplate;
    resume?: { position: "prefix" | "option"; argv: ArgTemplate };
  };
  /** 省略表示不支持 headless。 */
  headless?: {
    prefix: string[];
    argv: string[];
    newSession?: ArgTemplate;
    resume: { prefix?: string[]; position: "option" | "positional"; argv: ArgTemplate };
    prompt: "stdin" | "stdin-dash";
    /** 必须放在最后的可变参数选项。 */
    trailing?: string[];
  };
  /** 条目自带环境。 */
  env?: Record<string, string>;
}

const EFFORTS_STD = ["low", "medium", "high", "xhigh", "max"];
const CODEX_EFFORTS = ["low", "medium", "high", "xhigh", "max", "ultra"];
const codexEfforts = (ceiling: string): string[] => CODEX_EFFORTS.slice(0, CODEX_EFFORTS.indexOf(ceiling) + 1);

export const AGENT_CATALOG: readonly AgentCatalogEntry[] = [
  {
    id: "claude",
    displayName: "Claude Code",
    homepage: "https://docs.claude.com/en/docs/claude-code/overview",
    detect: { command: "claude", versionArgs: ["--version"] },
    launch: { command: "claude" },
    fullAccessArgs: ["--dangerously-skip-permissions"],
    options: {
      models: [
        { id: "fable", label: "Fable", efforts: EFFORTS_STD, fast: false },
        { id: "opus", label: "Opus", efforts: EFFORTS_STD, fast: true },
        { id: "sonnet", label: "Sonnet", efforts: EFFORTS_STD, fast: false },
        { id: "haiku", label: "Haiku", efforts: [], fast: false },
      ],
      model: {
        argv: ["--model", "{v}"],
        conflicts: [
          { match: "flag", value: "--model" },
          { match: "flag=", value: "--model=" },
        ],
      },
      effort: {
        argv: ["--effort", "{v}"],
        conflicts: [
          { match: "flag", value: "--effort" },
          { match: "flag=", value: "--effort=" },
        ],
      },
      fast: {
        argv: ["--settings", '{"fastMode":true}'],
        conflicts: [
          { match: "flag", value: "--settings" },
          { match: "flag=", value: "--settings=" },
        ],
      },
    },
    interactive: { prompt: "positional", resume: { position: "option", argv: ["--resume", "{id}"] } },
    headless: {
      prefix: [],
      argv: ["-p", "--output-format", "stream-json", "--verbose"],
      newSession: ["--session-id", "{uuid}"],
      resume: { position: "option", argv: ["--resume", "{id}"] },
      prompt: "stdin",
      // worktree 工具会移走 transcript 导致 --resume 失效（参照 agent-autoloop）
      trailing: ["--disallowedTools", "EnterWorktree,ExitWorktree"],
    },
  },
  {
    id: "codex",
    displayName: "Codex",
    homepage: "https://developers.openai.com/codex",
    detect: { command: "codex", versionArgs: ["--version"] },
    launch: { command: "codex" },
    fullAccessArgs: ["--dangerously-bypass-approvals-and-sandbox"],
    options: {
      models: [
        { id: "gpt-6.2-sol", label: "GPT-6.2 Sol", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-6.2-astra", label: "GPT-6.2 Astra", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-6.1-terra", label: "GPT-6.1 Terra", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-6.1-sol", label: "GPT-6.1 Sol", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-6-astra", label: "GPT-6 Astra", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-6-sol", label: "GPT-6 Sol", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-6-luna", label: "GPT-6 Luna", efforts: codexEfforts("max"), fast: true },
        { id: "gpt-5.6-sol", label: "GPT-5.6 Sol", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-5.6-terra", label: "GPT-5.6 Terra", efforts: codexEfforts("ultra"), fast: true },
        { id: "gpt-5.6-luna", label: "GPT-5.6 Luna", efforts: codexEfforts("max"), fast: true },
      ],
      model: {
        argv: ["-m", "{v}"],
        conflicts: [
          { match: "flag", value: "-m" },
          { match: "flag", value: "--model" },
          { match: "flag=", value: "--model=" },
          { match: "config", value: "model" },
        ],
      },
      effort: {
        argv: ["-c", "model_reasoning_effort={v}"],
        conflicts: [
          { match: "config", value: "model_reasoning_effort" },
          { match: "flag", value: "--reasoning-effort" },
        ],
      },
      fast: { argv: ["-c", "service_tier=priority"], conflicts: [{ match: "config", value: "service_tier" }] },
    },
    interactive: { prompt: "positional", resume: { position: "prefix", argv: ["resume", "{id}"] } },
    headless: {
      prefix: ["exec"],
      argv: ["--json"],
      resume: { prefix: ["exec", "resume"], position: "positional", argv: ["{id}"] },
      prompt: "stdin-dash",
    },
  },
  {
    id: "pi",
    displayName: "Pi",
    homepage: "https://github.com/badlogic/pi-mono",
    detect: { command: "pi", versionArgs: ["--version"] },
    launch: { command: "pi" },
    fullAccessArgs: [],
    options: {},
    interactive: { prompt: "positional" },
  },
  {
    id: "agy",
    displayName: "Antigravity (agy)",
    homepage: "https://antigravity.google/docs/cli",
    detect: { command: "agy", versionArgs: ["--version"] },
    launch: { command: "agy" },
    fullAccessArgs: ["--dangerously-skip-permissions"],
    options: {
      model: {
        argv: ["--model", "{v}"],
        conflicts: [
          { match: "flag", value: "--model" },
          { match: "flag=", value: "--model=" },
        ],
      },
      effort: {
        argv: ["--effort", "{v}"],
        conflicts: [
          { match: "flag", value: "--effort" },
          { match: "flag=", value: "--effort=" },
        ],
      },
    },
    interactive: {
      prompt: ["--prompt-interactive", "{v}"],
      resume: { position: "option", argv: ["--conversation", "{id}"] },
    },
  },
];

export const agentById = (id: string): AgentCatalogEntry | undefined => AGENT_CATALOG.find((e) => e.id === id);

// Only these public, path-free diagnostics may cross from dispatch into the task UI.
const dispatchReasons = new Map<string, string>([
  ["launch_configuration_changed", "启动程序、参数或受控配置已变化，请重新选择。"],
  ["layout_unavailable", "工作区无法放置新会话，请检查标签数量和布局。"],
  ["provider_not_installed", "在执行机器上未找到该 CLI，请检查安装位置。"],
  ["AGENT_DISABLED", "该 CLI 已停用，请在 Home CLI 设置中启用。"],
  ["manual_launch_only", "当前仅支持手动启动，尚无受控受理通道。"],
  ["HEADLESS_UNSUPPORTED", "当前 CLI 不支持无界面运行。"],
  ["controlled_configuration_unavailable", "请检查受控运行配置、启动参数和环境。"],
  ["controlled_arguments_unsupported", "受控派遣不支持当前启动参数，请移除自定义参数。"],
  ["dispatch_environment_unavailable", "受控派遣不支持当前环境变量，请检查启动配置。"],
  ["controlled_helper_missing", "未找到受控启动程序，请检查桌面安装。"],
  ["controlled_home_unsafe", "受控资料目录不可用，请检查隔离路径和访问权限。"],
  ["provider_binary_unsafe", "程序未通过安全检查，请核对可执行文件和写入权限。"],
  ["provider_option_unsupported", "当前 CLI 不支持所选模型或推理选项，请重新选择。"],
  ["native_executable_required", "请选择原生可执行文件（.exe）。"],
  ["provider_version_unavailable", "无法读取 CLI 版本，请检查程序路径、运行环境和执行权限。"],
  ["provider_version_unsupported", "受控派遣需要 Codex CLI 0.170.0 或更高版本。"],
  ["provider_binary_changed", "CLI 或受控启动程序已变化，请重新核对。"],
  ["app_server_unavailable", "当前 Codex 无法启动 app-server，请检查安装。"],
  ["app_server_protocol_unsupported", "当前 app-server 不支持所需的标准输入输出协议。"],
  ["claude_mode_unsupported", "Claude Code 不支持当前受控启动方式。"],
  ["claude_model_unsupported", "Claude Code 不支持当前模型或推理选项组合，请重新选择。"],
  ["claude_bidirectional_stream_required", "受控派遣需要支持双向 stream-json 的 Claude Code。"],
  ["claude_control_protocol_unsupported", "当前 Claude Code 缺少受控派遣所需的启动选项。"],
  [
    "agy_login_required",
    "AGY 派发账户未登录，请在独立的 agy-home 目录下设置 HOME 和 ANTIGRAVITY_CLI_HOME 后执行 agy login。",
  ],
  ["agy_acp_no_controls", "AGY ACP 仅在本轮结束时确认结果，不支持回问和中断。"],
  ["pi_rpc_unavailable", "无法启动 Pi RPC，请检查 Pi 安装和运行目录。"],
  ["pi_rpc_protocol_unsupported", "当前 Pi 不支持受控派遣所需的 RPC 或隔离选项。"],
  ["workspace_write_bridge_unverified", "当前平台或程序摘要未通过写入核验，请改用只读。"],
  ["resume_bridge_unverified", "当前程序未通过原生恢复核验。"],
  ["workspace_write_approval_required", "尚未批准当前工作区写入。"],
  ["workspace_write_profile_unsupported", "当前目标不支持工作区写入。"],
  ["read_only_vault", "资料库只读，无法派遣。"],
  ["remote_offline", "远端机器未连接，请在 Home CLI 中重新连接。"],
  ["remote_directory_unavailable", "远端工作目录未授权或已变化。"],
  ["remote_bridge_unverified", "远端受控配置或协议未通过核验。"],
  ["remote_provider_unsupported", "远端机器未提供此 CLI 的受控通道。"],
  ["remote_mcp_unsupported", "远端目标不支持本机任务工具授权。"],
  ["task_mcp_requires_new_controlled_codex", "任务工具授权仅支持受控 Codex 新建会话。"],
  ["task_mcp_authorization_inactive", "任务工具授权已失效。"],
  ["SPACE_INVALID", "工作目录已失效，请在原机器重新选择。"],
  ["PERMISSION_DENIED", "当前身份没有该目录的执行权限。"],
  ["NOT_FOUND", "原会话或工作目录已不存在。"],
  ["session_unavailable", "所选会话已失效或无法使用"],
  ["session_ended", "所选会话已结束。"],
  ["input_owned", "会话忙，正在等待释放输入权。"],
  ["binding_unverified", "正在核实原会话的进程和受理能力。"],
  ["history_writer_busy", "原生历史正被占用，请稍后重试。"],
  ["profile_requires_new_thread", "此权限需要新建会话。"],
  ["native_resume_evidence_unavailable", "当前安装无法核验原生历史恢复。"],
  ["history_selection_changed", "原生历史已变化，请重新选择。"],
  ["provider_acceptance_unavailable", "当前 CLI 缺少可核验的受理通道。"],
  ["provider_generation_unavailable", "原会话无法接收下一轮受控输入。"],
  ["model_unavailable", "所选模型或推理选项已失效，请重新选择。"],
]);

export function dispatchTargetReason(reason: string | null | undefined) {
  return dispatchReasons.get(reason ?? "") ?? "当前目标不可用，请检查机器、目录和 CLI 配置。";
}

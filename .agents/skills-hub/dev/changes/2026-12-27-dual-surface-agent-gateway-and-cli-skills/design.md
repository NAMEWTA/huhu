# 架构设计：双接口面架构、AI 网关（渐进发现 MCP）、外部 MCP 正名与 Orca 式 CLI Skills（C2）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

本轮仅规划。页面与状态定位以走查记录为准，未确认的界面不进入实施。

## 问题

Huhu 当前把两种本质完全不同的消费者硬揉在同一份 `CapabilityRegistry`（数百个能力）里：
- **确定性人类 UI（Web / Desktop / Android）**需要细粒度的表单草稿、布局状态、分步预览、暂存区与分页 RPC（0 Token 税，频繁随 UI 改版迭代）。
- **概率性 AI 代理（CLI / MCP）**需要粗粒度、语义稳定、单步闭环、受字符预算保护的意图动作（MCP 每多 1 个工具每轮白烧 150–450 tokens，且不擅长跨 5 轮传递多个 epoch 或手算 256KiB Base64 SHA-256）。

同时，三个外围边界混杂放大了心智负担：
1. 内置对外 `/mcp` 网关与连接第三方上游的 `plugins/mcp` 同名且界面混杂；
2. 挂接多个外部上游 MCP 后 `tools/list` 动辄突破 80–200 工具，直接打穿客户端上下文与工具数上限（Alma PM-011）；
3. 随包技能通过 `syncBundledSkills` 强行写入每个 Vault 的 `.agents/skills/`，污染用户资料库且无法按实际启用的插件动态裁剪说明。

## 用法（调用者视角）

### 用法 1：外部 AI CLI Harness（Claude Code / Codex / Pi / AGY）零污染上手

```bash
# 1. 无需在 Vault 安装任何 .agents/skills 文件，直接通过 CLI 渐进获取版本匹配指南
huhu skills list --json
huhu skills get huhu-cli
huhu skills get huhu-memory --reference search-and-chronology

# 2. 直接执行高频动词命令（底层 1 次调用服务端 Agent Surface，零重复编排）
huhu notes search "架构重构" --limit 5 --json
huhu notes write "工作/方案.md" --mode append --stdin --intent-key "ik_plan_01" < summary.md
huhu memory search "发布流程" --project huhu --json
huhu tasks list --view needs-me --json
```

### 用法 2：无 Shell MCP 客户端在直出与渐进模式间无缝切换

```jsonc
// 场景 A：只开内置预设 personal-assistant (8 个工具 <= 16) → direct 模式直接返回 8 个粗粒度工具
// 场景 B：启用 plugins/external-mcp 接入 GitHub + Notion (共 72 个授权工具 > 16) → auto 自动切换 progressive 模式：
// tools/list 仅返回 2 个元工具 (< 600 tokens):
//   1. huhu_tools_search({ query, exact?, source?, scope?, limit? })
//   2. huhu_tools_invoke({ tool, arguments, intentKey? })

// 第 1 步：模型检索需要的工具（本地 node:sqlite 内存 FTS5 < 5ms，已按白名单预过滤）
{ "name": "huhu_tools_search", "arguments": { "query": "笔记 搜索 github issue", "limit": 5 } }

// 第 2 步：模型直接执行（实时重检白名单 + 上游态 + AbortSignal + 幂等键 + 输出预算截断）
{ "name": "huhu_tools_invoke", "arguments": { "tool": "github__create_issue", "arguments": { "title": "..." }, "intentKey": "ik_gh_1" } }
```

### 用法 3：内置插件开发者注册接口（编译期隔离防错）

```ts
// plugins/notes 只需专注注册左轨 Workbench RPC，不再写任何 exposable/defaultExposed 开关！
api.defineWorkbenchRpc(notesDescriptors.save, handler);

// packages/agent-surface 集中维护全部面向 AI 的粗粒度门面工具（编译期强制 keywords/presets/maxOutputChars）
export const notesWriteTool = defineAgentTool({
  publicName: "notes_write",
  domain: "notes",
  title: "创建或更新笔记",
  description: "在 Vault 内新建、覆盖、追加笔记或修改 frontmatter；冲突时返回可读差异。",
  keywords: ["note", "markdown", "write", "append", "笔记", "写入", "追加"],
  scope: "write",
  risk: "normal",
  presets: ["personal-assistant", "dev-workbench"],
  maxOutputChars: 8_000,
  idempotency: "durable",
  intentRequired: true,
  input: NotesWriteInputSchema,
  output: NotesWriteOutputSchema,
  handler: async (ctx, input) => { /* 1 次编排完成读写与修订检测 */ },
});
```

## 形态

### 物理目录与包依赖拓扑（零循环 DAG）

```text
packages/contracts/src/
├── workbench-rpc.ts       # 左轨工作台 RPC 契约（无 exposable / defaultExposed / individualExposure）
├── agent-tool.ts          # 右轨 AgentTool 契约、AgentPresetId、DiscoveryMode、ProgressiveToolEntry
└── agent-access.ts        # 全新 .huhu/gateway/agent-access.json Schema（替代 tool-access.json）

packages/kernel/src/
├── workbench/
│   ├── registry.ts        # WorkbenchRegistry（仅供 desktop / web:* / plugin:*）
│   └── dispatcher.ts      # 左轨调度、幂等、权限与审计
└── agent-gateway/
    ├── registry.ts        # AgentToolRegistry（仅装 packages/agent-surface 工具）
    ├── access-policy.ts   # 读取/更新 .huhu/gateway/agent-access.json（3 预设 + overrides + external）
    ├── tool-index.ts      # node:sqlite 内存 FTS5 工具检索引擎（4 权重列 + catalogHash 快照缓存，<5ms）
    ├── progressive-mcp.ts # 2-Tool (huhu_tools_search / huhu_tools_invoke) + 可选 notifications/tools/list_changed
    ├── mcp-server.ts      # 精简 /mcp Streamable HTTP 服务端（auto / direct / progressive）
    ├── task-credentials.ts# 保留 30 分钟单任务临时 MCP 令牌与 AbortSignal 级联撤销
    └── external-bridge.ts # ExternalMcpBridge 极简插件槽位接口

packages/agent-surface/    # 新增独立包 @huhu/agent-surface（MCP 与 CLI 唯一共享门面！）
└── src/
    ├── index.ts           # 统一注册表与 3 个预设与高级自定义
    ├── budget.ts          # 统一输出字符预算截断（默认 16,000 字符）、续读游标提示与敏感值脱敏
    ├── presets.ts         # readonly-knowledge(4) / personal-assistant(8) / dev-workbench(14) / custom
    └── tools/             # vault.ts / notes.ts / memory.ts / tasks.ts / automations.ts / sessions.ts

plugins/external-mcp/      # 重命名自 plugins/mcp（@huhu/plugin-external-mcp，defaultEnabled: false）
└── src/{engine,ui}/       # 专管外连 stdio/HTTP/SSE 上游、OAuth、本机许可；实现 ExternalMcpBridge；27 个管理 RPC 仅进左轨

apps/cli/src/
├── main.ts                # 一屏高密度 --help 与顶层命令装配
├── connect.ts             # 诚实错误诊断（区分沙箱 EPERM/EACCES 与 ECONNREFUSED）
├── skills/                # 复刻 Orca CLI Skills 体系
│   ├── catalog.ts         # 构建期生成的版本匹配主题与引用表（零磁盘安装依赖）
│   ├── host-gate.ts       # 可选主机能力门控（连接 Engine 时自动过滤已停用插件的文档块）
│   └── command.ts         # huhu skills list / huhu skills get <topic> [--references|--reference|--full] [--json]
└── commands/
    ├── agent/             # notes / memory / tasks / automations / sessions（直调右轨 Agent Surface）
    ├── local/             # ssh-transfer / engine / host / access（仅限调用者本机的确定性编排）
    └── call.ts            # 高级兜底逃生舱 huhu call <capability>（在 --help 中标为高级）
```

### 渐进发现 MCP 四条安全铁律与边界细节

1. **搜前白名单预过滤**：`huhu_tools_search` 先对当前会话 `McpSessionPrincipal`（及 `TaskMcpCredentials`）允许的内置 + 外部集合求交集再进 FTS5——未授权工具连名称都不可探测。
2. **调时实时重鉴**：`huhu_tools_invoke` 执行前实时核对白名单、插件与上游在线态、`AbortSignal` 与 `intentKey`，防止客户端凭记忆或旧缓存盲调。
3. **禁止递归套娃**：`huhu_tools_search` 与 `huhu_tools_invoke` 本身绝不进入可被检索或调用的工具目录。
4. **伴随能力补齐与大 Schema 折衷**：命中工具声明的 `companions`（且在白名单内）自动附带返回；单个外部工具 `inputSchema` 超过 `3,000` 字符时，`search` 返回顶层字段摘要并标注 `schemaTruncated: true`，由模型按需调用 `huhu_tools_search({ exact: "<toolName>" })` 取完整 Schema。

### Orca 式 CLI Skills 交付与 Host Gate 机制

复刻 Orca `src/cli/skills/skill-guide-get.ts` 与 `skill-guide-host-gate.ts`：
- 技能源文件继续在仓库 `skills/` 目录下维护（新增分主题结构：`huhu-cli`、`huhu-memory`、`huhu-tasks`、`huhu-notes`、`huhu-homecli`、`huhu-dev`，各自含 `SKILL.md` 与 `references/*.md`）。
- 构建期脚本将 `skills/` 编译为版本匹配的内置只读表打包进 `apps/cli`（彻底删除 `apps/engine/src/bundled-skills.ts` 与开机写 `.agents/skills/` 逻辑）。
- `huhu skills list` / `get` 默认纯离线读取内置表（零 Engine 依赖、零网络、零磁盘污染）；当检测到在线 Engine 或显式指定 `--vault` / `--engine` 且文档含 `<!-- huhu-host-gate: plugin:<id> -->` 标记块时，单次查询已启用插件并静默裁剪未启用功能的段落。

## 综合决策

- **选择「物理双注册表分离」而非「单表加 `surface` 字段」**：遵循零兼容红利，从 TypeScript 类型层面彻底杜绝前端开发者误把 UI 表单 RPC 暴露进 MCP，且全仓 AI 能力一目了然集中在 `packages/agent-surface/src/tools/`。
- **选择「本地 `node:sqlite` 内存 FTS5」而非「调小模型做 `ToolSearch`」**：检索耗时 `< 5ms`、0 API 费用、离线可用，不依赖用户先配好 AI CLI 就能搜工具。
- **选择「纯 CLI `huhu skills list/get`」替代「自动写入 Vault `.agents/skills/`」**：彻底解决同步污染 Vault、只读 Vault 跳过、与外部 Harness 自有技能目录冲突以及版本陈旧不同步问题。

## 接受的权衡

- **我们接受在一次性重构中批量移除 10 个插件里 数百个描述符上的 `exposable`/`defaultExposed`/`individualExposure` 字段**，换取从此以后插件开发零暴露心智负担与彻底消灭误暴露风险。
- **我们接受把 `plugins/external-mcp` 设为 `defaultEnabled: false`**，普通用户不再默认看到外部 MCP 聚合面板，换取默认工作台与 AI 网关极简开箱体验；需要聚合第三方 MCP 时在插件中心一键开启即可。
- **我们接受移除旧 `huhu --skill` 参数和 `.agents/skills/huhu-*` 自动同步**，以换取 Orca 式多主题渐进按需读取（`huhu skills list/get`）与干净的 Vault 文件树。

## 考虑过的替代方案

1. **保留单表 `CapabilityRegistry` + `surface?: "workbench" | "agent"` 可选字段**
   - **拒绝理由**：保留兼容壳会让 数百个旧描述符长期背负冗余字段，且容易在后续新增插件时因忘记标 `surface` 重新退化为内部 RPC 泄漏。
2. **使用 3-Tool 渐进发现（`search` → `describe` → `invoke`）**
   - **拒绝理由**：多增加一整轮 LLM 往返延迟；2-Tool 中 `search` 直接返回 Top-5 精简 Schema（超大 Schema 才用 `exact` 补读），1 搜 1 调即可完成，兼顾低 Token 与低延迟。
3. **继续自动同步 `.agents/skills/` 同时额外保留 `huhu skills get`**
   - **拒绝理由**：违背用户明确指示（“不需要直接安装到 `.agents/skills` 里了”）与零兼容原则，双轨维护会产生文档漂移。

## 开放问题与风险

- `packages/kernel/src/capabilities/agents-owned-files.ts` 在创建个人技能时调用 `isBundledSkillName`。04 移除为自动同步专设的路径占用逻辑。个人文件权限、路径校验、同名冲突、未完成暂存处理仍按现有约束运行。随包目录在 CLI 内按版本只读解析，不读取同名个人文件作为内置技能。旧资料库中的文件不改名、不删除、不自动更新。

## 实施交接

01 先冻结注册和主体边界，02 提供预设与领域注册，03 接入渐进发现并切换外部插件。04 的技能目录可以独立推进。05 接回 04、C0.03、C1.05 与 C1.06，组合 CLI、授权和来源界面。领域命令由 C3.05 和 C4.05 分别接入。

[本模块计划](plan.md)与[总编排](../2026-12-27-huhu-next-architecture-program/plan.md)给出直接依赖和验证选项。[原型](prototype/index.html)对应的[走查记录](prototype-review.md)列出候选范围。本轮只准备这些材料。

## 按用途区分三种 Skill 和一份现场

[协作进度查询](spec.md#协作进度查询)只增补 `huhu-homecli` 现有主题的 reference 和 `sessions_list` 参数。`hc --skill` 来自目标机，介绍其可用命令。C1 的模式 Markdown 由用户选择并按版本绑定到启动。C2 的离线指南只说明如何用。实际进度由 C1 从获权的终端与文件组装，网关不得解析共享根，也不支持借 `--reference` 读取任意本机文档。

本轮复核 `apps/cli/src/main.ts` 和 `apps/engine/src/bundled-skills.ts`。保留 CLI 离线延迟读取和轻量启动。撤掉开库技能同步时同步核对 `boot-vault.ts`、健康诊断、`install-bundled-skill` 在途记录和共享 Vault 操作日志。不得把旧安装重新接管、任意清除已准备的操作或连带删除通用创建与恢复机制。

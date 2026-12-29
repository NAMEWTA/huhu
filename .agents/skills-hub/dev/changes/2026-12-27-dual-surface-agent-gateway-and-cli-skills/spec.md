# 双接口面架构、AI 网关（渐进发现 MCP）、外部 MCP 正名与 Orca 式 CLI Skills 规格（C2）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

## 本批交接与行为边界

内置 MCP 默认未开启。预设按实现、运行状态、工具开放与当前主体授权交集裁剪。只读 4 项，助理在其上加 4 项，开发在助理之上仅加 memory_grep、memory_context、tasks_dispatch、automations_list、sessions_list、sessions_interact 六项。automations_run、tasks_respond、memory_forget 仅在高级自定义显式授权后开放。外部已批准条目单独计入渐进阈值。已有本地管理命令仍检查原主体，不能借 huhu call 把左轨暴露给 Agent。C0.03 交付两组授权及来源控件，T05 组合。仅 T05 连接 C1 会话，T02 不占用其他成员的领域实现文件。

## 问题

当前 Huhu 存在四类密切关联的对外接口问题：
1. 工作台 RPC 通过 `exposable` 参与 MCP 目录筛选，造成极高 Token 税、用户授权配置过载、以及 SSH 256KiB 分块和 5 步知识仪式等不适合大模型的碎片接口。
2. 内置对外 `/mcp` 服务与外部第三方 MCP 上游聚合插件 `plugins/mcp` 命名和界面混杂，且 27 个 `mcp.*` 管理接口反被标为可对外暴露。
3. 挂接多个外部 MCP 上游后，全量注入 `tools/list` 会迅速突破数十上百个工具，严重劣化模型选工具准确率并撑爆上下文。
4. `apps/cli` 快捷命令太少而依赖 `huhu call <内部名>`；同时 Engine 在打开可写 Vault 时自动向 `.agents/skills/` 写入随包技能，污染资料库且缺乏按主题与参考文档渐进读取的能力。

## 目标体验

- **配置 MCP 一目了然**：在核心「AI 网关」页面一键开启 `/mcp` 并从 4 种配置方式（只读知识库 / 个人助理 / 开发工作台 / 高级自定义）中选择；想接入 Notion/GitHub 等外部 MCP 时，去插件中心按需开启「外部 MCP（`external-mcp`）」插件。
- **小集合直出、大集合渐进**：授权工具 `<= 16` 个时直接返回精简粗粒度工具定义；接入外部上游使授权工具 `> 16` 个时自动切换为 2-Tool 渐进发现模式（`huhu_tools_search` + `huhu_tools_invoke`，固定 `< 600 tokens`）。
- **外部 AI CLI Harness 零污染使用**：Vault 磁盘上不再自动生成 `.agents/skills/huhu-*`；模型通过 `huhu skills list`、`huhu skills get <topic> [--reference <name>]` 按需拉取版本匹配指南，并用 `huhu notes` / `huhu memory` / `huhu tasks` / `huhu sessions` 高频动词命令零入场税完成任务。

## 来源与约束

- 用户 2026-12-27 需求：双接口门面重构、精简 MCP/CLI 暴露、区分内外 MCP 统一对外、实现 MCP 渐进式发现、CLI 优先与 Orca 式 `huhu cli` 获取 skills（不安装到 `.agents/skills`）、零历史兼容。
- 学习档案：`huhu-dual-surface-refactor`（000001–000002）、`huhu-vs-alma-architecture`（000002–000004）。
- 参考源码（固定提交）：
  - Orca `f4cacbba`：`src/cli/skills/{skills,skill-guide-get,skill-guide-host-gate,bundled-skill-guide-table}.ts`、`src/cli/specs/skills.ts`
  - Alma `df7b74cbd`：`bin/alma`、`electron/alma-cli-help.test.ts`、`electron/tools/{activeToolSet,toolSearch}.ts`、`electron/turn-tool-gate.ts`
- 项目规范：根 `AGENTS.md` 零兼容直接替换；`dev-huhu-mode` 纯净接入（只走 MCP/CLI，不装 Hook）；`design-system.md` 与 `zh-modern-web-guidance`（AI 网关与外部 MCP UI 改造前需通过 `dev-prototype` 确认）。

## 影响关系

- **核心层改动**：`packages/contracts`、`packages/kernel`、`packages/agent-surface`（新增）、`packages/vault`（移除 Vault 磁盘同步逻辑，保留技能源索引校验）、`apps/engine`、`apps/cli`、`packages/workbench/src/gateway/`。
- **插件层改动**：全部内置插件描述符清理 `exposable` / `defaultExposed` / `individualExposure`；`plugins/mcp` 整体重命名为 `plugins/external-mcp` 并修改 `builtin-plugin-meta.ts` 与 `builtin-engine-registry.ts`。
- **下游消费**：C3（`plugins/memory`）与 C4（`plugins/tasks`）在 `packages/agent-surface` 注册其右轨工具、在 `apps/cli/src/commands/agent/` 接入高频命令、在 `skills/` 注册分主题指南。

## 场景与行为契约

### 场景 1：双注册表隔离与预设包授权
- 条件：新打开或已存在的 Vault 使用全新 `.huhu/gateway/agent-access.json` 策略文件。
- 行为：用户通过「AI 网关」开启 `/mcp` 并选择 `readonly-knowledge`、`personal-assistant` 或 `dev-workbench` 预设；同时前端页面调用左轨工作台 RPC。
- 结果：
  1. 桌面/Web 工作台继续无障碍调用全部左轨 `WorkbenchRegistry` RPC；
  2. `/mcp` 的 `tools/list` 仅返回对应预设内的右轨 `AgentToolRegistry` 工具（`readonly-knowledge` ≤ 4 工具、`personal-assistant` ≤ 8 工具、`dev-workbench` ≤ 14 工具），`personal-assistant` 总 Schema `< 3,500 tokens`；
  3. 任何未进入 `AgentToolRegistry` 的左轨 UI RPC（含 `externalMcp.*` 27 个管理能力、`ssh.transfers.upload.*` 分块能力）在 `/mcp` 中永远不可见、不可调用。
- 重要边界：修改单工具微调（`overrides`）或撤销访问密钥后，已建立的 MCP 会话立即按最新策略拒调并受 `AbortSignal` 级联断流。

### 场景 2：渐进发现 MCP（`auto` / `direct` / `progressive`）
- 条件：用户启用 `plugins/external-mcp` 并发布外部上游工具，使当前会话授权可见的工具总数达到 50 个（`> 16`），`discoveryMode` 为默认 `auto`。
- 行为：MCP 客户端依次调用 `tools/list`、`huhu_tools_search` 与 `huhu_tools_invoke`。
- 结果：
  1. `tools/list` 仅返回 `huhu_tools_search` 与 `huhu_tools_invoke` 两个元工具，固定 Schema `< 600 tokens`；
  2. `huhu_tools_search({ query: "...", limit: 5 })` 通过 `node:sqlite` 内存 FTS5 在 `< 5ms` 内检索并返回已授权集合中的 Top-N 命中工具（含 `inputSchema` 与已授权 `companions`）；单个工具 Schema 超过 `3,000` 字符时返回顶层字段摘要与 `schemaTruncated: true`，支持 `{ exact: "<toolName>" }` 取完整定义；
  3. `huhu_tools_invoke({ tool, arguments, intentKey })` 实时复核白名单、插件与上游在线状态、幂等键与输出字符预算（默认上限 16,000 字符），返回紧凑 JSON 结果；
  4. 若客户端声明支持 `listChanged`，可在激活工具后按会话发送 `notifications/tools/list_changed`。
- 重要边界：
  - 未授权工具在 `huhu_tools_search` 中绝不出现，直接传给 `huhu_tools_invoke` 必须返回明确的 `CAPABILITY_NOT_EXPOSED` / `permission-denied`；
  - 将 `huhu_tools_search` 或 `huhu_tools_invoke` 作为 `tool` 参数传给 `huhu_tools_invoke` 时立即拒绝，禁止递归套娃。

### 场景 3：外部 MCP 插件正名与默认关闭隔离
- 条件：新建 Vault 启动 Engine。
- 行为：检查内置插件状态与 AI 网关界面。
- 结果：
  1. 原 `plugins/mcp` 已不复存在，替换为 `plugins/external-mcp`（ID `"external-mcp"`，包名 `@huhu/plugin-external-mcp`，`defaultEnabled: false`）；
  2. 未启用 `external-mcp` 时，内核「AI 网关」照常提供本机 `/mcp` 开关、3 个预设和高级自定义、CLI 配置引导与审计日志，零外部上游负担；
  3. 启用 `external-mcp` 后，其通过 `ExternalMcpBridge` 挂载已批准发布的外部条目，自身管理界面仅处理外部上游配置、OAuth、本机执行许可与诊断。
- 重要边界：停用 `external-mcp` 瞬间，所有外部上游路由立即失效，内置预设工具与本机 `/mcp` 监听不受影响。

### 场景 4：Orca 式 CLI Skills 按需获取（彻底停止写入 `.agents/skills`）
- 条件：用户新建或打开一个可写 Vault；外部 AI CLI Harness 运行 `huhu skills` 命令。
- 行为：观察 Vault 磁盘并依次执行 `huhu skills list [--json]`、`huhu skills get <topic>`、`huhu skills get <topic> --references`、`huhu skills get <topic> --reference <name>`、`huhu skills get <topic> --full`。
- 结果：
  1. 打开可写 Vault 后，Engine **绝不在 `<vault>/.agents/skills/` 创建或覆盖任何随包技能文件**；
  2. 无需启动 Engine，`huhu skills list` 离线列出版本匹配的全部主题（`huhu-cli`、`huhu-notes`、`huhu-memory`、`huhu-tasks`、`huhu-homecli`、`huhu-dev`）及单行说明；
  3. `huhu skills get <topic>` 默认返回紧凑核心指南 Markdown；`--references` 列出可用参考文档名；`--reference <name>`（可输入裸名或 `references/<name>.md`）返回单篇参考文档；`--full` 组合完整文档；
  4. 当连接到运行中 Engine（指定 `--vault` 或 `--engine`）且指南含主机能力门控块时，自动剔除当前 Vault 已停用插件对应的段落或引用；整篇引用被门控剔除时拒绝返回并给出明确原因。
- 重要边界：互斥参数组合（如同时传 `--full` 与 `--reference`）返回退出码 2 和清晰错误说明。

### 场景 5：Agent-First `huhu` CLI 高频动词与诚实错误诊断
- 条件：外部 Coding Agent 在本地 Shell 或受限无网沙箱中调用 `huhu` CLI。
- 行为：运行 `huhu --help`、高频动词命令（`notes search/read/write`、`memory ...`、`tasks ...`、`sessions ...`、`ssh upload/download`）或在无网沙箱内连接 Engine。
- 结果：
  1. `huhu --help` 在一屏高密度文本内清晰列出全部顶层高频命令与单行用途，受自动化契约单测保护；
  2. 高频动词直接调用服务端右轨 `AgentToolRegistry`（1 次往返完成编排），写命令支持 `--stdin`、`--file` 与 `--intent-key`，输出支持 `--json` 且受预算保护；本机磁盘分块编排（`ssh upload/download`）与 Engine 启停留在 CLI 本地；
  3. 遇到 `EPERM` / `EACCES` 时明确告知调用者“当前处于操作系统/沙箱网络拦截环境，Engine 可能正常运行，勿盲目重启”，与 `ECONNREFUSED`（提示具体 `huhu engine start --vault ...` 命令）严格区分。

## 协作进度查询

一个 worker 要核对谁已交回，另一个人在同一工作区内看板核查。两者读取 [C1 的同一份派发与进度](../2026-12-27-homecli-unified-ai-herdr-substrate/collaboration.md#cli-与看板读取同一进度)。以下为拟议 CLI，不改变预设工具总数或授权默认值。

| 调用 | 输入和结果 | 拒绝与边界 |
| --- | --- | --- |
| `huhu skills get huhu-homecli --reference collaboration` | 离线说明模式、共享根、清单、同号回执和核对顺序。通过已有 `--references` 可发现 | 无运行态。无主机时只看文档，显式选择主机时遵守 host gate。不能代替用户编辑模式或安装外部 Skill |
| `huhu sessions list --json` | 已授权根会话可带 `topicId`。模式启动上下文也可告知这个不含秘密的 ID | 先按插件、主体、库、机器、工作区与可见会话过滤。ID、标签和文件名不授予权限 |
| `huhu sessions progress --topic <topicId> [--cursor <cursor>] --json` | 在 `sessions_list` 内使用只读 progress 查询。返回 C1 版本、读取时间、新鲜度、可见节点、当前派发、报告与阶段。CLI 与 MCP 同主体同投影 | 拒绝不属于当前授权范围的主题和任意路径，过期游标明确要求重查。不可用不返回空成功。只返回预算内完整条目，给续页指针，不能裁断 JSON 或暴露隐藏计数 |
| `sessions_interact` 与任务答复 | 只接受原工具允许、当前独立授权且能按意图回读的动作。已关联任务的问题回到 C4 | 查进度不授权运行、回复、审批、原始按键、接管、kill 或改清单。无权者不能从搜索结果、错误和日志获得路径、提示词或未授权节点 |

**验收**。离线读主题时不连 Engine，在线进度不走本机文件兜底。用同一份跨机器样本比较 CLI、直接 MCP 和渐进发现后的调用。验证换库、停用、撤权、同名主题、超预算分页和跨主体旧游标。确认只读查询后无 PTY 连接、无文件或已读变更，原有 4 / 8 / 14 工具上限和 16 / 17 发现切换仍成立。

## 验收

- [ ] 全仓源码中不再存在 `exposable`、`defaultExposed`、`individualExposure`、`tool-access.json`、`plugins/mcp/`、`syncBundledSkills` 与旧 5 步 `KNOWLEDGE_GUIDE`。
- [ ] 开启 `personal-assistant` 预设后，`/mcp` `tools/list` 工具数 `<= 8`、总 Schema 估算 `< 3,500 tokens`；开启 `dev-workbench` 工具数 `<= 14`。
- [ ] 挂载 50 个模拟外部 MCP 工具（默认 `discoveryMode: "auto"`）时，`tools/list` 仅返回 2 个元工具（`< 600 tokens`）；`huhu_tools_search` 延迟 `< 5ms`、绝不泄漏未授权工具；`huhu_tools_invoke` 实时重检白名单并拒绝自递归调用。
- [ ] `plugins/external-mcp` 默认关闭；启停不影响内核 `/mcp` 服务；27 个 `externalMcp.*` 能力全部仅注册在 `WorkbenchRegistry`。
- [ ] 打开新建可写 Vault 后，`.agents/skills/` 不存在任何 Huhu 自动生成文件；离线运行 `huhu skills list`、`huhu skills get huhu-cli`、`--references`、`--reference`、`--full` 全部返回预期内容，主机门控正确裁剪已停用插件内容。
- [ ] `apps/cli/test/cli-help-contract.test.ts` 与连接诊断单测（`EPERM` vs `ECONNREFUSED`）全绿；CLI 与 MCP 对同一组右轨门面工具输入输出语义一致。

## 实现决定

- 在 `packages/contracts/src/builtin-plugin-meta.ts` 中把 `mcp` 键直接替换为 `external-mcp`（`cssPrefix: "extmcp-"`，`defaultEnabled: false`），同步更新 `apps/engine/src/builtin-engine-registry.ts`、`packages/contracts/src/public-host.ts` 路由映射（`/gateway` 承载 AI 网关、`/external-mcp` 承载外部 MCP）。
- `packages/agent-surface/src/tools/memory.ts` 与 `tasks.ts` 在 C2 落地时先对接当前可用实现/接口槽位，待 C3 与 C4 实施时直接切换至新引擎实现（保持公共工具名 `memory_search`、`tasks_list` 等契约稳定）。
- `skills/` 目录重组为按领域拆分的精简技能包，移除旧 `huhu-guide` 中的 5 步知识检索与 SSH 分块 MCP 示例。

## 验证决定

- 真实入口：Kernel 双注册表与渐进 MCP 单测、`packages/agent-surface` 契约与预算单测、`plugins/external-mcp` 桥接单测、`apps/cli` 真实进程 CLI 与技能获取测试、以及 AI 网关页面 E2E。
- 重要回归风险：现有大量 E2E/单测通过 `tool-access.json` 开放 `vault.info` 或 `notes.*`（如 `scripts/smoke-cli.sh`、`tests/e2e/workflows/linux-server-package.spec.ts`），必须在同一 Change 中统一切换到 `agent-access.json` 与新 CLI/技能入口。

## UI（适用时）

- 涉及「AI 网关」核心页面重构（整合 `/mcp` 开关、3 个预设和高级自定义、渐进发现阈值设置、CLI 与技能获取引导、审计与测试台）以及「外部 MCP」插件页面净化。
- [可操作原型](prototype/index.html)及[走查范围](prototype-review.md)已列出，涉及界面按用户确认的对应版本落地。

## 范围之外

- 不实现第三方外部 MCP 服务器本身。
- 不提供 `huhu skills export` / `install` 等落盘命令（用户 2026-12-27 明确：`huhu skills` 保持纯读 `list`/`get`，确保文档严格跟随 CLI 版本）。
- 不实现远程 E2E 隧道（归属 C5）。

## 现状证据

- `packages/kernel/src/capabilities/define.ts`：`CapabilityContract`（L53–L80）、`CapabilityRegistry`；观察于 `8a90cb28b`（2026-12-27）。
- `packages/kernel/src/mcp.ts`：`KNOWLEDGE_GUIDE`（L129–L137）、`builtinMcpDirectory`、`ExternalMcpTools`；观察于 `8a90cb28b`（2026-12-27）。
- `packages/kernel/src/exposure.ts`：`TOOL_ACCESS_FILE = ".huhu/gateway/tool-access.json"`、`ExposureStore`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/mcp/huhu-plugin.json`：当前 ID `"mcp"`、`defaultEnabled: true`、27 项能力；观察于 `8a90cb28b`（2026-12-27）。
- `apps/engine/src/bundled-skills.ts`、`packages/vault/src/bundled-skills.ts`、`apps/cli/src/main.ts`（`--skill`）；观察于 `8a90cb28b`（2026-12-27）。

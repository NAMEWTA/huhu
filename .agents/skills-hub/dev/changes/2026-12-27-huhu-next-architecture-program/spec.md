# Huhu 下一代架构整体规格（跨 Change 契约与组合验收）

## 问题

当前 Huhu（`v0.0.23` @ `ea1aabcba`）虽已形成「本地 Vault + Node 24 Engine + 多插件工作台」的坚实基础，但在向**开放给外部 AI CLI Harness 的个人长期记忆与人机协作工作台**演进时，暴露出五大结构性失配：

1. **插件边界与 AI 执行通道割裂**：旧 Knowledge/Wiki/Memory 塞在 `plugins/notes` 内部，自建了直连 HTTP 的 `KnowledgeModel`（`model-transport.ts`）；`plugins/homecli` 又单独维护着 4 套受控 CLI 驱动与只限 `automations` 使用的 `homecli.promptSessions`，缺乏面向全仓插件的统一 AI/Herdr 执行抽象，且在长会话资源治理、倒序日志扫描与可靠输入投递上距离生产级仍有差距。
2. **人机接口面与 AI 代理面混杂**：~758 个前端细粒度 RPC 靠布尔 `exposable` 直接 1:1 暴露进 MCP 目录，造成每轮上万 Token 税、用户面对上百复选框无所适从、5 步知识仪式与 256KiB Base64 分块等反人类工具；内置 `/mcp` 服务与外部上游聚合插件 `plugins/mcp` 命名和职责混在一起；`apps/cli` 快捷命令过少，而随包技能靠开机自动写入 `<vault>/.agents/skills/` 污染用户资料库。
3. **Wiki 与长期记忆耦合在笔记插件中且难以被外部 Harness 通用消费**：旧 `.huhu/knowledge/` 协议仪式感过重、缺少 Alma 级别的自动记忆形成（对话提取、两阶段去重、时间锚点防漂移、生物睡眠巩固、无向量优雅降级与人物/日记分层），未能作为独立外置插件让 Claude Code / Codex / Pi / AGY 等任意 AI CLI Harness 通过统一 CLI 搜索调用。
4. **Tasks 插件在 Todo、Issue 与 Agent Inbox 之间严重撕裂**：二值 `open|completed` 状态逼出 7 套重叠状态机，Agent 提问与交付结果在列表和灵动岛失明，底部评论框无法触发 Agent，1,076 行删除状态机与硬编码 GitHub/Mail 渠道拖累演进。
5. **跨网远程访问与多端形态受限**：缺少零信任 1对1 E2E 加密中继与四级自适应直连，桌面关闭窗口即停 Engine，缺少为 Mac/Win/Linux/Android 四端服务的薄客户端适配层与弱网状态合并账本。

## 目标总体架构

```mermaid
flowchart TB
    subgraph External["外部世界与多端薄客户端"]
        Harnesses["所有外部 AI CLI Harnesses<br/>Claude Code · Codex · Pi · AGY · OpenCode"]
        RemoteClients["无 Shell MCP 客户端 / 远端桌面 / 未来 Android 壳"]
        DesktopWeb["Desktop (Electron) · Web (apps/web)"]
    end

    subgraph Entry["C2 & C5 · 顶层薄入口与安全传输层"]
        CLI["apps/cli (huhu CLI)<br/>高频动词直调 AgentSurface + 本地文件/进程编排<br/>+ Orca 式 huhu skills list/get (零 .agents 污染)"]
        Relay["C5: packages/relay-e2e + apps/relay + 内核 RemoteIngressPort<br/>一设备一 Key 零明文 E2E 隧道 · LAN/Tailscale/WebRTC/Relay"]
        Gateway["C2: Kernel AI 网关 (/mcp)<br/>AgentToolRegistry (14-16 粗粒度工具) · 4 预设包<br/>自动 2-Tool 渐进发现 (FTS5 <5ms)"]
    end

    subgraph Surfaces["C2 · 物理分离双接口面"]
        Left["左轨 WorkbenchRegistry<br/>仅供 Desktop/Web/Android UI 与插件内部"]
        Right["右轨 packages/agent-surface (AgentToolRegistry)<br/>MCP 与 CLI 共同复用 · 统一字符预算与幂等守卫"]
    end

    subgraph Plugins["清晰的领域插件边界（零兼容重写）"]
        PNotes["plugins/notes (知识库 · 纯净版)<br/>Markdown 笔记 · 档案 · 编辑器 · 文件资源"]
        PMem["C3: plugins/memory (全新独立)<br/>长期记忆 · Wiki 蒸馏 · 人物档案 · 每日笔记<br/>Alma 级提取/去重/生物睡眠巩固/无向量降级"]
        PTasks["C4: plugins/tasks (彻底重构)<br/>双向事务总线 TaskHubBridge × Omni-Inbox × Issue × Todo<br/>.huhu/tasks/ 纯 MD 真相源 + 可重建 SQLite 派生缓存"]
        PExtMcp["C2: plugins/external-mcp (重命名 · 默认关)<br/>专职连接外部第三方 MCP 上游 · ExternalMcpBridge"]
        PRemote["C5: plugins/remote-access (全新独立 · 默认关)<br/>E2E Tunnel Agent/Responder · LAN/WebRTC · 配对与诊断"]
        PAuto["plugins/automations · ledger · mail · safe · ssh · versioning"]
    end

    subgraph Substrate["C1 · 统一 AI 与 Herdr 执行底座"]
        HomeCLI["plugins/homecli + @huhu/herdr-client<br/>六层 Herdr 虚拟化 · 三级资源治理 · 多机 Mesh<br/>唯一内部 AI 接口 homecli.ai + 多机执行 homecli.herdr"]
    end

    Harnesses -->|"CLI 首选 + skills get"| CLI
    RemoteClients -->|"MCP / 加密隧道"| Relay
    Relay --> Gateway
    Relay --> Left
    DesktopWeb --> Left
    CLI --> Right
    Gateway --> Right
    PExtMcp -.->|"按需挂载外部条目"| Gateway

    Right --> PNotes & PMem & PTasks & PAuto & HomeCLI
    Left --> PNotes & PMem & PTasks & PExtMcp & PRemote & PAuto & HomeCLI
    PRemote -.->|"经内核 RemoteIngressPort 注入解密流量"| Relay
    PMem -->|"所有 AI 提取/去重/睡眠/Wiki 综合"| HomeCLI
    PTasks -->|"四维多机派发/问答/Steer"| HomeCLI
    PNotes -.->|"按需 AI 能力"| HomeCLI
    PAuto -->|"定时提示词 / 睡眠与提取排期"| HomeCLI
    PAuto -->|"每日睡眠与提取计划调度"| PMem
```

## 全局架构红线（所有 5 个 Change 必须共同遵守）

1. **零历史兼容，一次替换清除**：严格执行根 [AGENTS.md](../../../../../AGENTS.md)。不写旧格式读取器、迁移器、兼容别名、双写或过渡开关；被替换的代码、契约、配置、测试与文档在同一 Change 中彻底删除。
2. **严守插件模块边界**：
   - `plugins/notes`（保持「知识库」原名）只管 Markdown 笔记、档案、批注、模板、文件资源与编辑器，彻底剥离所有后期形成的 Knowledge / Wiki / Memory 代码与模型调用；
   - `plugins/memory` 只管长期记忆、Wiki 蒸馏、人物档案、日记与检索巩固，不自建 LLM HTTP 客户端；
   - `plugins/homecli` 是全仓**唯一**与 `herdr-core` 和 AI CLI（Claude Code / Codex / Pi / AGY）交互的执行层，所有插件的 AI 调用**严格只走 AI CLI / `herdr-core`**（零直连 LLM HTTP 端点），对外通过受控内部服务契约 `homecli.ai` / `homecli.herdr` 供所有业务插件调用；
   - `plugins/tasks` 是整个工作台的**双向事务总入口（Bidirectional Work Hub）**，通过统一协议 `TaskHubBridge` 接受任意插件推入（带交互动作按钮）、将用户的点击/回复反向回调给原插件执行动作并回写时间线、以及向订阅插件广播任务结案事件；不硬编码具体渠道，通过 `homecli.herdr` 完成四维多机派发；
   - `plugins/external-mcp`（默认关闭）只负责外连第三方 MCP 上游，经内核 `ExternalMcpBridge` 挂载；内核 AI 网关只负责对外暴露；
   - `plugins/remote-access`（默认关闭）只负责本机/服务器侧的 E2E 加密远程访问（Tunnel Agent/Responder、LAN `:23019`、WebRTC STUN、扫码配对与连接诊断），经内核最小槽位 `RemoteIngressPort` + `GatewayTokens` 接入，停用即彻底关闭全部外连与端口监听；跨端共享协议与薄客户端基础分别留在 `packages/relay-e2e`、`apps/relay`、`apps/desktop` 与 `packages/workbench`。
3. **接入保持纯净（不注入外部 Harness Hook）**：遵循 `dev-huhu-mode`，不为 Claude Code / Codex / Pi / AGY / `herdr-core` 写入全局配置或安装 `PreToolUse` Hook，也不再自动向用户 Vault 的 `.agents/skills/` 安装技能文件。
4. **本地存储分层红线（Vault `.huhu/*` 清晰归属 + Node 24 `node:sqlite`）**：严禁引入绑定 Electron/Node 原生 ABI 的新 C++ 扩展（如 `better-sqlite3`、`sqlite-vec` 原生 `.dll/.so`）。全仓严格遵循四层路径约定：
   - **每插件 Vault 持久化目录（`<vault>/.huhu/<plugin-id>/`）**：各插件独立持久化真相（如 `.huhu/memory/`、`.huhu/tasks/`、`.huhu/homecli/`、`.huhu/gateway/`、`.huhu/external-mcp/`、`.huhu/remote-access/`、`.huhu/automations/`），其中业务知识/任务/时间线坚持人类可读纯文本 Markdown/JSON、天然可 Git 同步；**当插件通过 `homecli.ai` 发起旁路 AI CLI 调用时，默认直接以本插件的 `.huhu/<plugin-id>/` 作为 AI CLI 的沙箱工作目录（`cwd`）**。
   - **可重建派生索引缓存（`<vault>/.huhu/cache/<plugin-id>/`）**：使用 Node 24 原生 `node:sqlite STRICT` 存储可随时删掉并从真相文件 100% 确定性重建的 FTS5/查询投影索引缓存（如 `.huhu/cache/search.sqlite`、`.huhu/cache/tasks/index.sqlite`），不进 Git。（注：长期记忆的动态事实表与 30 天归档池属于真相存储，留在 `<vault>/.huhu/memory/memory.db`。）
   - **单机临时运行态（`<vault>/.huhu/runtime/<machineId>/<plugin-id>/` 与 `.huhu/local/`）**：仅存本机在途执行回执、心跳、受控 CLI 私有 HOME 与锁文件，不进 Git。
   - **全局主机数据（`<userData>/` 与 OS 密钥环）**：跨 Vault 复用的大体积资源与系统凭据（如本地 `q8` Embedding 权重缓存、OS 密钥环、多机 `PairingStore`）。
5. **零私有业务周期定时器**：除传输层 ACK/心跳/面板租约外，所有业务定时（每日睡眠巩固、记忆提取排期、提醒计划）统一接入 `plugins/automations` 调度器，必须通过 `oxlint` 的 `huhu-scheduling/no-private-periodic-timer` 规则。
6. **UI 规范与原型门禁**：所有新界面与重设计界面严格遵循 [design-system.md](../../notes/context/design-system.md)（`@layer` 分层、模块前缀、具名控件、零颜色字面量、四主题×三密度），先执行 `zh-modern-web-guidance`，并在编码前通过 `dev-prototype` 产出经用户确认的 HTML 原型。

## 跨 Change 组合验收场景

全部 5 个 Change 整合后，必须在同一整合版本上端到端验证以下 6 条组合场景：

- [ ] **场景 G1 · 外部 Harness 纯 CLI 闭环（C1 + C2 + C3）**：在新 Vault 中不向 `.agents/skills/` 写入任何文件；外部 AI CLI Harness 运行 `huhu skills list` 与 `huhu skills get huhu-memory`，随后执行 `huhu memory add`、`huhu memory search`、`huhu memory grep`、`huhu memory context` 均成功返回且受输出预算保护。
- [ ] **场景 G2 · HomeCLI 驱动长期记忆形成与睡眠巩固（C1 + C3 + Automations）**：在 HomeCLI 完成一段 AI CLI 会话后，由 `plugins/memory` 通过 `homecli.ai` 提取长期记忆并做两阶段去重（附时间锚点与项目作用域）；触发睡眠巩固 Dry-Run 与实跑后，经 `homecli.ai` 完成聚类综合与主题 Wiki 蒸馏，旧条目进入 30 天软归档且可按批次无损恢复。
- [ ] **场景 G3 · 全仓旧知识模块零残留验证（C2 + C3）**：`plugins/notes` 仅保留笔记与档案功能；仓库中不再存在旧 `knowledge.*` 5 步仪式、`packages/kernel/src/model-transport.ts`、旧 `tool-access.json` 与 `plugins/mcp` 目录；`pnpm typecheck`、`pnpm knip`、`check-plugin-manifests` 全部 0 错误。
- [ ] **场景 G4 · 渐进发现 MCP 与外部 MCP 隔离（C2）**：默认开启 `personal-assistant` 预设时 `/mcp` `tools/list` 精确返回精简内置工具且总 Schema 体积 `< 3,500 tokens`；启用 `plugins/external-mcp` 挂载模拟上游使授权工具总数超过 16 时，自动切换为 2-Tool（`huhu_tools_search` + `huhu_tools_invoke`）固定 `< 600 tokens`，未授权工具搜不到且调不动，`externalMcp.*` 管理能力绝不出现在外部 MCP 目录中。
- [ ] **场景 G5 · 双向事务中枢 `TaskHubBridge` × 纯 Markdown 真相源 × HomeCLI 多机指挥台闭环（C1 + C2 + C3 + C4）**：外部来源与内部插件经 `tasks.hub.ingest` 投递新任务（外来落入 `triage` 不自动启 Agent）；全部任务规格、不可变时间线与收件态落盘为 `<vault>/.huhu/tasks/items/<id>/{task.md, thread/*.md, inbox.json}`，手动删掉 `.huhu/cache/tasks/index.sqlite` 重启可 100% 无损重建；用户在 Tasks 卡片上直接点击 `mail`/`memory` 声明式动作按钮反向驱动原插件执行并落盘 `thread/*-action_receipt.md`；通过四级目标选择器选定 `主机 × Space × CLI × 会话` 派发执行，运行噪音被 Turn Settlement 折叠，提问与交付点亮 `ModuleRail` 红点与灵动岛深链；经 `SmartComposer`（`tasks.respond`）答复/续跑并按 `D` 确认完成（向 `memory` 广播 `task.completed`），8 秒内按 `Z` 安全撤销且不误重启 Agent。
- [ ] **场景 G6 · 零信任 E2E 加密远程访问闭环（C2 + C4 + C5）**：桌面 Engine 开启常驻守护并签发单设备配对二维码；模拟客户端经 `apps/relay` 完成 ECDH P-256 + HKDF + AES-GCM 握手后，通过同一加密隧道调用 `/api/v1/call`、订阅 `/ws/events`、操作 HomeCLI 终端与完成一条 `Needs me` 确认；抓包验证中继零明文、撤销单设备 `keyId` 瞬间断流且其他设备不受影响、模拟 5 秒中继闪断靠 `so:1` 30 秒停车续传无感恢复。

# 工作台复刻源码

实施票从本页取源码。先核对 Huhu 现有调用方，按四份规格指定的文件移植代码、布局、提示词或有测试的行为。目标文件沿用 Huhu 目录、tokens、宿主接口和能力描述符。实际移植时在原票验收报告及复用台账写下采用的文件、改动理由和对应验收。[批次调度](program.md) · [复用台账](../../../../../../../docs/upstream/ledger.md)

本机文件分两处。票下的绝对路径是固定提交的副本，文件链接指向同一版本。文末另列各官方默认分支的本次检出，可用来查看后续修订。若要采用另一版，先对比所用模块的差异，再把新 SHA 与验收影响记入成员决定。已有摘录或带本地修改的目录均保留。

## 知识库

[规格 §3](../feature_2026-11-29-issue-18-knowledge-memory/spec.md) 的 R16-a–i 是首条 Wiki 的复制清单，M0 冻结源至目标映射，M7a/M9a 落地。官方文档、论文和既有依赖说明用于核对相应行为与指标。

| 实施票与行为 | 可直接读取的固定源码及出处 | 移植到 Huhu 的内容 |
| --- | --- | --- |
| M0、M9a · R16-a/b/c/f/g | `/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/managed-agents/knowledge-wiki/distill_documents_into_knowledge_wiki.ipynb` [notebook](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/distill_documents_into_knowledge_wiki.ipynb) | 从 cell 12 抽取 WIKI_SCHEMA、Extractor、Resolver，cell 16/30 适配读取引导，cell 18 转译 build_request 到 Notes 的编译调度。 |
| M7a、M9a · R16-d/e/f | `/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/managed-agents/knowledge-wiki/prompts/analyzer_system.md` [Analyzer](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/analyzer_system.md)<br>`/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/managed-agents/knowledge-wiki/prompts/organizer_system.md` [Organizer](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/organizer_system.md)<br>`/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/managed-agents/knowledge-wiki/prompts/lead_system.md` [Lead](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/lead_system.md) | 复制三份提示词原文再适配。Notes 写 staging、校验权限与版本，由单个 writer 发布。 |
| M1、M9a、M9b · R16-h/i | `/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/managed-agents/knowledge-wiki/utilities.py` [utilities](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/utilities.py) | 转译 normalize_any、batch_documents、wiki_lint、check_run/check_build 等，保留格式覆盖、源修订和失败反馈。 |
| M4、M5、M7b · R01 | `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/write/src/phase1.rs` [提取](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/src/phase1.rs)<br>`/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/ext/memories/templates/memories/read_path_v2.md` [读取引导](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/ext/memories/templates/memories/read_path_v2.md) | Notes 准入与有界加载。保留原句、修订、来源和回执边界。 |
| M4、M5、M7b · R01 | `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/ext/memories/src/tools/ad_hoc_note.rs` [用户原指令](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/ext/memories/src/tools/ad_hoc_note.rs)<br>`/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/write/src/phase2.rs` [整合阶段](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/src/phase2.rs) | 将用户原句、证据与整合结果分别保存，重试用同一工作意图。 |
| M4、M5、M10 · R03 | `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/tools/session_search_tool.py` [会话检索](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/session_search_tool.py)<br>`/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/tools/memory_tool_store.py` [记忆读写](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/memory_tool_store.py)<br>`/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/tools/skill_provenance.py` [Skill 来源](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/skill_provenance.py) | 复用有界会话读窗、冻结读取和技能来源记录，用 Huhu 来源授权校验每次读写。 |
| M8、M9b · R05/R07 | `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/wiki_ingest_batch.go` [Wiki 批次](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_ingest_batch.go)<br>`/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/wiki_page.go` [页版本](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_page.go) | 移植增量批处理和页面版本语义，源撤回时使受影响页先行失效。 |
| M3、M5 · R03 | `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/tools/threat_patterns.py` [分级扫描](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/threat_patterns.py) | 在 Notes 的摄取、载入及发布边界适配威胁分级与有界扫描。 |
| M8、M9a/b · R04/R05 | `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/memory-session-tombstones.ts` [墓碑](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-session-tombstones.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/compile.ts` [Wiki 编译](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/compile.ts) | 复用撤回、人工块和编译缓存，接到同一套 Huhu 治理代次与发布合同。 |
| M2、M7a/b · R06/R07 | `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/repository/memory_extraction.go` [提取事务](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/repository/memory_extraction.go)<br>`/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/clear_fencing_test.go` [代次测试](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/clear_fencing_test.go) | 按 Huhu 的写队列与租约移植清除栅栏、断点和迟到结果测试。 |
| M6 · R08 | `/home/wta/projects/huhu/temp/sources/pinned/qmd-8be0c423/src/store.ts` [过滤与检索](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/qmd-8be0c423/test/rrf-trace.test.ts` [RRF 用例](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/test/rrf-trace.test.ts) | 在获准候选内做词法/向量 Top-K，再按排名融合，复用现有 Vault 查询入口。 |
| M0、M6 · R12 | `/home/wta/projects/huhu/temp/sources/pinned/sqlite-vec-04d28bd2/sqlite-vec.c` [向量扩展](https://github.com/asg017/sqlite-vec/blob/04d28bd21773981e2d266bbf6aa4efbd011eb4f6/sqlite-vec.c)<br>`/home/wta/projects/huhu/temp/sources/pinned/sqlite-vec-04d28bd2/site/using/js.md` [Node 接口](https://github.com/asg017/sqlite-vec/blob/04d28bd21773981e2d266bbf6aa4efbd011eb4f6/site/using/js.md) | 为 Engine utilityProcess 探针对照加载路径与过滤能力，测量后选择后端。 |
| M8 · R09 | `/home/wta/projects/huhu/temp/sources/pinned/graphiti-343a7bb1/graphiti_core/edges.py` [双时态字段](https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/graphiti_core/edges.py) | 移植有效时间与获知时间的语义，接到 Huhu 当前授权与遗忘检查。 |
| M7b、M8 · R10 | `/home/wta/projects/huhu/temp/sources/pinned/openhanako-9a6cabf8/lib/memory/dream/runner.ts` [整理运行](https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/dream/runner.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/openhanako-9a6cabf8/lib/memory/dream/revision-store.ts` [修订记录](https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/dream/revision-store.ts) | 复用输入 hash、待应用结果和修订恢复，适配 Automations 的发生身份。 |
| M7b · R13 | `/home/wta/projects/huhu/temp/sources/pinned/letta-code-1483609d/src/agent/subagents/builtin/reflection-v2.md` [反思提示](https://github.com/letta-ai/letta-code/blob/1483609d948e1de7de0f38e56113d6452e7d20ca/src/agent/subagents/builtin/reflection-v2.md) | 在 Notes 反思阶段保留纠错顺序、根证据与隔离规则。 |
| M10 · Skills 文件合同 | `/home/wta/projects/huhu/temp/sources/pinned/agentskills-83021e2b/docs/specification.mdx` [SKILL.md 规格](https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/specification.mdx) | 按 hash 审批草案、过滤敏感来源后导出；接入继续走现有 MCP/CLI。 |
| M0 · R11 可选来源 | `/home/wta/projects/huhu/temp/sources/pinned/mem-basicmachines-co-basic-memory-4ddb5947/NOTE-FORMAT.md` [笔记格式](https://github.com/basicmachines-co/basic-memory/blob/4ddb594706d3572f1a037c3deb67ad14ff3413b8/NOTE-FORMAT.md) | 文件导航的备查资料；标签及引用以 Huhu 的 YAML/Notes 合同为准。 |
| M0 · R11 可选来源 | `/home/wta/projects/huhu/temp/sources/pinned/openviking-1e21e539/docs/en/concepts/03-context-layers.md` [目录与上下文层](https://github.com/volcengine/OpenViking/blob/1e21e5396eeef334c29b5c31035a93668b84f8df/docs/en/concepts/03-context-layers.md) | 目录导航的备查资料。采用哪个文件实现，由 M0 在台账注明。 |
| M0–M4 · 现有来源与授权 | `/home/wta/projects/huhu/plugins/notes/src/engine/service.ts` [Notes 领域服务](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/notes/src/engine/service.ts)<br>`/home/wta/projects/huhu/packages/kernel/src/exposure.ts` [Kernel 策略](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/kernel/src/exposure.ts) | 先保留现有的 note 身份、条件写与授权入口，再接来源修订、发布和检索。 |

## homecli

主要 UI 取固定版 herdr-app 的 defaults 与 mods。已确认原型覆盖的画面、关闭后果和余下的有数据对照见[07 报告](../feature_2026-11-30-issue-19-homecli/evidences/07-workbench-prototype.md)。

| 实施票与行为 | 可直接读取的固定源码及出处 | 移植到 Huhu 的内容 |
| --- | --- | --- |
| 01–03 · 宿主发现与维护 | `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src/core_bin.rs` [HC 发现](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/core_bin.rs)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src/setup.rs` [安装与恢复](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/setup.rs) | 从官方逻辑适配宿主发现、用户级准备与错误反馈，由 Engine 决定是否可执行。 |
| 01、02、04 · machine 与协议 | `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/schema/hc.openrpc.json` [RPC schema](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/crates/herdr-core/src/cli.rs` [CLI 映射](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/cli.rs)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/docs/machines.md` [机器维护](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/machines.md) | 接入 packages/herdr-client。登录交互使用官方 CLI，协议重连使用 machine.connect，更新走 hc machine update。 |
| 04、07、08 · 工作区与标签 | `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/spaces/main.js` [Spaces 树](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/spaces/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/tabs/main.js` [标签](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/tabs/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/pane/main.js` [分栏](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/pane/main.js) | 把动作、菜单与布局转译到当前 Agent 工作台与 WorkspaceCanvas。共享标签栏按 U01 接入。 |
| 07–09 · 关闭、菜单与工作区状态 | `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/confirm/main.js` [聚合确认](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/confirm/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/menu/main.js` [上下文菜单](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/menu/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/workspace-chrome/main.js` [工作区框架](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/workspace-chrome/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/worktree/main.js` [worktree](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/worktree/main.js) | 结合 01 的对象与关闭合同转译真实后果，沿用 Huhu 的共享标签、焦点与宿主路径。 |
| 07、09 · 设置、快捷键和新增 | `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/frame/settings/main.js` [设置](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/frame/settings/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/frame/palette/main.js` [命令面板](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/frame/palette/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/machine-add/main.js` [新增机器](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/machine-add/main.js) | 复刻设置与命令入口，机器添加走 Engine 的官方 HC 接入。 |
| 07、09 · Agent 与文件工具 | `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/agents/main.js` [Agents](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/agents/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/peek/main.js` [Peek](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/peek/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/files/main.js` [Files](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/files/main.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/changes/main.js` [Changes](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/changes/main.js) | 复刻树、临时预览、文件与更改区，连接真实 workspace/host 数据和授权。 |
| 08 · 拖放与终端视图 | `/home/wta/projects/huhu/temp/sources/pinned/orca-cc18af50/src/renderer/src/components/tab-group/WorkspaceTabDragLayer.tsx` [拖放层](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/tab-group/WorkspaceTabDragLayer.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/orca-cc18af50/src/renderer/src/components/terminal-pane/viewport/use-terminal-container-fit-sync.ts` [终端尺寸](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/terminal-pane/viewport/use-terminal-container-fit-sync.ts) | 使用现有布局树，按目标 pane 提交一次版本变更，回归两个 TerminalView 消费者。 |
| 08、09 · 输入与作用域 | `/home/wta/projects/huhu/temp/sources/pinned/t3code-213cd2e0/apps/web/src/components/terminal/terminalInputWriter.ts` [输入写入器](https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/components/terminal/terminalInputWriter.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/t3code-213cd2e0/apps/web/src/terminalUiStateStore.ts` [终端 UI 状态](https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/terminalUiStateStore.ts) | 按运行身份对齐输入/恢复。HC 协议、xterm 及 Huhu 状态所有者延用现有实现。 |
| 01 · 次要交互参考 | `/home/wta/projects/huhu/temp/sources/pinned/heeler-48708788/Sources/Heeler/Console/ConsoleWorkspaceCards.swift` [工作区卡片](https://github.com/ZingerLittleBee/Heeler/blob/487087882e7464a3c408a625cc8c4cc16d46eafd/Sources/Heeler/Console/ConsoleWorkspaceCards.swift)<br>`/home/wta/projects/huhu/temp/sources/pinned/heeler-48708788/Sources/Heeler/Console/HostConnectionDetailView.swift` [Host 详情](https://github.com/ZingerLittleBee/Heeler/blob/487087882e7464a3c408a625cc8c4cc16d46eafd/Sources/Heeler/Console/HostConnectionDetailView.swift) | 只核对 Host/Workspace 的状态呈现，主要可移植源码来自 herdr-app。 |
| 02、05、08 · Huhu 现有运行时 | `/home/wta/projects/huhu/packages/herdr-client/src/client.ts` [HC 客户端](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/herdr-client/src/client.ts)<br>`/home/wta/projects/huhu/plugins/agent-cli/src/engine/history/scanner.ts` [原生历史](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/agent-cli/src/engine/history/scanner.ts)<br>`/home/wta/projects/huhu/packages/ui/src/components/TerminalView.tsx` [公共终端视图](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/ui/src/components/TerminalView.tsx) | 沿现有边界扩展 machine 身份、分页及输入，不复制第二份终端组件。 |

## SSH 工作台

R01–R12 的上游行为及取舍见[原 Issue §3](../feature_2026-11-30-issue-20-ssh-workbench/source/issue-20.md)。Termix 及其三个插件分别对应主机与分栏、终端、文件、隧道，生产连接归 Huhu 的 SshManager。

| 实施票与行为 | 可直接读取的固定源码及出处 | 移植到 Huhu 的内容 |
| --- | --- | --- |
| 01、03、04 · R01/R02 | `/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/src/backend/hosts/jump-host-chain.ts` [跳板链](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/backend/hosts/jump-host-chain.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/src/ui/ssh/dialogs/HostKeyVerificationDialog.tsx` [逐跳信任](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/ssh/dialogs/HostKeyVerificationDialog.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/src/ui/sidebar/build-host-tree.ts` [主机树](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/sidebar/build-host-tree.ts) | 复刻四节点过程与交互，适配既有 SshManager、ModuleCredentials 与设备信任。 |
| 03、05 · R03 | `/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/src/ui/shell/split/split-tree.ts` [分栏树](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/split-tree.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/src/ui/shell/split/SplitView.tsx` [分栏视图](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/SplitView.tsx) | 接现有 SSH 工作区、活动 pane 和 U01 标签栏。 |
| 05 · R04 | `/home/wta/projects/huhu/temp/sources/pinned/tabby-dc72f059/tabby-core/src/components/splitTab.component.ts` [递归分栏](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-core/src/components/splitTab.component.ts) | 补足分割方向、拖放与焦点，将交互转译到 Huhu 的 React 视图。 |
| 05 · R05 | `/home/wta/projects/huhu/temp/sources/pinned/termix-ssh-terminal-da41a27a/src/frontend/terminal/Terminal.tsx` [终端视图](https://github.com/Termix-SSH/Plugin-SSH-Terminal/blob/da41a27a28f68d019a7c826ee72cfd24dbad4ccd/src/frontend/terminal/Terminal.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-ssh-terminal-da41a27a/src/backend/terminal-socket.ts` [终端通道](https://github.com/Termix-SSH/Plugin-SSH-Terminal/blob/da41a27a28f68d019a7c826ee72cfd24dbad4ccd/src/backend/terminal-socket.ts) | 移植终端工具栏与会话动作；SSH 插件拥有通道、确认与释放，公共视图经 #19 08 维护。 |
| 06 · R06 | `/home/wta/projects/huhu/temp/sources/pinned/termix-file-manager-5ce2d165/src/frontend/FileManager.tsx` [文件工作区](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/FileManager.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-file-manager-5ce2d165/src/frontend/components/NameConflictDialog.tsx` [冲突处理](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/components/NameConflictDialog.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-file-manager-5ce2d165/src/backend/session.ts` [会话](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/backend/session.ts) | 适配 FileSessions、TransferCenter 及客户端文件来源。 |
| 07 · R07 | `/home/wta/projects/huhu/temp/sources/pinned/termix-tunnels-9e5bad65/src/frontend/TunnelForm.tsx` [隧道表单](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/frontend/TunnelForm.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-tunnels-9e5bad65/src/backend/ssh-primitives.ts` [转发原语](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/backend/ssh-primitives.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-tunnels-9e5bad65/src/backend/manager.ts` [生命周期](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/backend/manager.ts) | 接到既有 forward-rules/forward-runs，分别核对保存、监听、传通与停止。 |
| 06 · R08 | `/home/wta/projects/huhu/temp/sources/pinned/electerm-d08c1162/src/client/components/sftp/sftp-entry.jsx` [双栏 SFTP](https://github.com/electerm/electerm/blob/d08c116248b744b77310d874240edb18505a9bd6/src/client/components/sftp/sftp-entry.jsx) | 复刻选择、刷新和目录联动，使用 Huhu 宿主文件接口。 |
| 06、09 · R09 | `/home/wta/projects/huhu/temp/sources/pinned/webssh2-8dfb4fa5/app/services/sftp/sftp-session.ts` [SFTP 会话](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/sftp/sftp-session.ts) | 复用同连接 SFTP 会话与 deadline，把错误映射到领域能力。 |
| 05、06 · R10 | `/home/wta/projects/huhu/temp/sources/pinned/netcatty-4b05b037/components/SftpSidePanel.tsx` [文件侧栏](https://github.com/binaricat/Netcatty/blob/4b05b03776f6506a86ca766062dc04f702e752f3/components/SftpSidePanel.tsx) | 移植绑定连接的侧栏交互，共享连接租约由 Huhu 管理。 |
| 02、04、07 · R11 | `/home/wta/projects/huhu/temp/sources/pinned/ssh2-6b10d5e7/lib/client.js` [实际连接与转发实现](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/lib/client.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/ssh2-6b10d5e7/README.md` [ssh2 协议接口](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/README.md)<br>`/home/wta/projects/huhu/temp/sources/pinned/ssh2-6b10d5e7/SFTP.md` [SFTP 合同](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/SFTP.md) | 对照既有 ssh2 依赖、认证和转发，继续使用本库对用户证书的补丁。 |
| 02、06 · R11 | `/home/wta/projects/huhu/temp/sources/pinned/node-ssh-4ebbb275/src/index.ts` [TS 包装](https://github.com/steelbrain/node-ssh/blob/4ebbb2752f6570df7a714dfac3e8c4d2698530b4/src/index.ts) | 对照现有连接的 Promise/取消接口，统一到 SshManager。 |
| 06 · R12 | `/home/wta/projects/huhu/temp/sources/pinned/ssh2-sftp-client-5b3df8d5/src/index.js` [传输实现](https://github.com/theophilusx/ssh2-sftp-client/blob/5b3df8d58d340cf765cfe901ff7dccf9584387ee/src/index.js)<br>`/home/wta/projects/huhu/temp/sources/pinned/ssh2-sftp-client-5b3df8d5/README.md` [服务器适用条件](https://github.com/theophilusx/ssh2-sftp-client/blob/5b3df8d58d340cf765cfe901ff7dccf9584387ee/README.md) | 依服务器实际能力判断传输和恢复条件。xterm 流控另按原 Issue 的官方指南及本机 TerminalView 验证。 |
| 01 · 现有 SSH 行为 | `/home/wta/projects/huhu/temp/sources/pinned/motty-2daa9db5/internal/workbench/known_hosts.go` [已知主机](https://github.com/t8y2/motty/blob/2daa9db582e16edf60a60b7ada26f47f808f973c/internal/workbench/known_hosts.go) | 历史移植以 Huhu 既有实现和台账为起点，补本次用户要求的工作台差异。 |
| 02、04、05 · Huhu 现有 SSH | `/home/wta/projects/huhu/plugins/ssh/src/engine/manager.ts` [连接管理](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/ssh/src/engine/manager.ts)<br>`/home/wta/projects/huhu/plugins/ssh/src/engine/terminal-bridge.ts` [SSH 终端桥](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/ssh/src/engine/terminal-bridge.ts)<br>`/home/wta/projects/huhu/patches/ssh2@1.17.0.patch` [Huhu 用户证书补丁](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/patches/ssh2@1.17.0.patch) | 沿用已安装的 ssh2 与 Huhu 补丁。上游默认分支快照用于查阅，依赖版本由本项目锁定。 |

## 工作台界面

界面修复按 U01/U02 的共享原语接入，U03–U08 各自负责相应页面。上游对照的主题、数据状态与窗口尺寸见[实施规格](../bug-fix_2026-11-30-workbench-ux-repair/spec.md)。

| 实施票与行为 | 可直接读取的固定源码及出处 | 移植到 Huhu 的内容 |
| --- | --- | --- |
| U02 · 日期与时间 | `/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/packages/react-aria-components/src/DatePicker.tsx` [日期及区间](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DatePicker.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/packages/react-aria-components/src/DateField.tsx` [分段输入](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DateField.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/packages/@internationalized/date/src/conversion.ts` [时区转换](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/%40internationalized/date/src/conversion.ts)<br>`/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/starters/tailwind/src/DatePicker.tsx` [布局与键盘起点](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/starters/tailwind/src/DatePicker.tsx) | 在 packages/ui 封装 React Aria Components，对接 HostDateField 与 Huhu tokens，复用 Calendar/TimeField。 |
| U03 · 属性与标签 | `/home/wta/projects/huhu/temp/sources/pinned/open-knowledge-44a2e0a6/packages/app/src/components/PropertyPanel.tsx` [笔记属性](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/PropertyPanel.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/open-knowledge-44a2e0a6/packages/app/src/editor/extensions/tag-view.ts` [行内标签](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/extensions/tag-view.ts) | 优先使用已在 packages/editor/src/vendor/open-knowledge 的文件。由 U03 接入 NoteEditorSurface 顶部，并清除正文标签渲染。 |
| U04 · 紧凑任务行 | `/home/wta/projects/huhu/temp/sources/pinned/super-productivity-718aed4c/src/app/features/tasks/task/task.component.html` [任务行](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task/task.component.html)<br>`/home/wta/projects/huhu/temp/sources/pinned/super-productivity-718aed4c/src/app/features/tasks/task/task.component.scss` [状态与密度](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task/task.component.scss) | 按上游布局和勾选/次要操作转译至 TaskViews、TaskEditor，使用 U01/U02。 |
| U05 · 账本九页 | `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/layouts/MainLayout.tsx` [主布局](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/layouts/MainLayout.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/pages/StatsPage.tsx` [报表](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/StatsPage.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/components/records/RecordFormDialog.tsx` [记账表单](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/components/records/RecordFormDialog.tsx) | 按页面结构和状态改造 plugins/ledger/src/ui，沿用现有业务与图表。 |
| U06 · 邮件三栏 | `/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx` [三栏入口](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src/components/conversations/conversation-workspace/conversation-pane.tsx` [会话阅读](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/conversations/conversation-workspace/conversation-pane.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src/components/mail/mail-composer/index.tsx` [写信](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/mail/mail-composer/index.tsx) | 直接移植 UI，接现有邮件能力、草稿与发件箱；账号、搜索、阅读与回复均从新壳可达。 |
| U08 · 扩展卡片和能力目录 | `/home/wta/projects/huhu/temp/sources/pinned/mcphub-f4aad3de/frontend/src/components/MarketServerCard.tsx` [扩展卡片](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/MarketServerCard.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/mcphub-f4aad3de/frontend/src/components/ServerToolConfig.tsx` [配置列表](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ServerToolConfig.tsx)<br>`/home/wta/projects/huhu/temp/sources/pinned/mcphub-f4aad3de/frontend/src/components/ui/ToolCard.tsx` [开关](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ui/ToolCard.tsx) | 适配 DiscoverPanel、ToolPolicyCatalog 的行选择、开关、筛选与批量操作，SSH 面板由 #20 08 维护。 |
| U01 · Huhu 共享控件 | `/home/wta/projects/huhu/packages/ui/src/components/DataTable.tsx` [DataTable](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/ui/src/components/DataTable.tsx)<br>`/home/wta/projects/huhu/packages/ui/src/components/Dialog.tsx` [Dialog](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/ui/src/components/Dialog.tsx)<br>`/home/wta/projects/huhu/packages/workbench/src/shell/AppShell.tsx` [工作台标签](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/workbench/src/shell/AppShell.tsx) | 扩展项目已有表格、对话框与导航。与用户确认的共享原型核对五个关闭动作、溢出和键盘焦点。 |
| U03 · Huhu 已引入的 OK 文件 | `/home/wta/projects/huhu/packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.tsx` [PropertyPanel](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/editor/src/vendor/open-knowledge/app/src/components/PropertyPanel.tsx)<br>`/home/wta/projects/huhu/plugins/notes/src/ui/documents/NoteEditorSurface.tsx` [编辑区](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/notes/src/ui/documents/NoteEditorSurface.tsx) | 复用随库现有属性面板与编辑会话，挂到文档顶部。 |
| U07 · 自动化与提醒 | `/home/wta/projects/huhu/plugins/automations/src/ui/RuleEditor.tsx` [规则编辑器](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/automations/src/ui/RuleEditor.tsx)<br>`/home/wta/projects/huhu/plugins/automations/src/ui/cron-presets.ts` [频率预设](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/automations/src/ui/cron-presets.ts) | 复用现有规则和预设，按确认原型组织表单。 |

## 可以成组复制的固定版本目录

以下目录包含对应 Git 子树的全部普通文件，并已按冻结提交逐文件核对。复制组件时可在同一目录查相邻的辅助函数、样式、测试和资源。其他实现的选定文件见上表，完整项目结构见对应检出。

| 仓库 | 本机冻结目录 | 该范围内文件数 |
| --- | --- | --- |
| anthropics/claude-quickstarts | `/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/managed-agents/knowledge-wiki` | 26 |
| herdrdev/herdr-app | `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults`<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src` | 557 |
| herdrdev/herdr-core | `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/schema`<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/crates/herdr-core/src`<br>`/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/docs` | 91 |
| Termix-SSH/Termix | `/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/src/ui`<br>`/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/src/backend/hosts` | 732 |
| Termix-SSH/Plugin-File-Manager | `/home/wta/projects/huhu/temp/sources/pinned/termix-file-manager-5ce2d165/src` | 141 |
| Termix-SSH/Plugin-SSH-Terminal | `/home/wta/projects/huhu/temp/sources/pinned/termix-ssh-terminal-da41a27a/src` | 126 |
| Termix-SSH/Plugin-Tunnels | `/home/wta/projects/huhu/temp/sources/pinned/termix-tunnels-9e5bad65/src` | 62 |
| adobe/react-spectrum | `/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/packages/react-aria-components/src`<br>`/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/packages/@internationalized/date/src`<br>`/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/starters/tailwind/src` | 151 |
| johannesjo/super-productivity | `/home/wta/projects/huhu/temp/sources/pinned/super-productivity-718aed4c/src/app/features/tasks` | 308 |
| saaangxy/HomiBook | `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src` | 119 |
| zhihui-hu/one-mail | `/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src` | 156 |
| samanhappy/mcphub | `/home/wta/projects/huhu/temp/sources/pinned/mcphub-f4aad3de/frontend/src` | 170 |

## 规格引用的其余文件

展开各仓库可复制其他已核对的绝对路径，包括测试、协议、许可证、操作说明及规格引用的参考截图。

<details>
<summary>adobe/react-spectrum（3 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/packages/react-aria-components/package.json` [固定文件](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/package.json)
- `/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/packages/react-aria-components/src/Calendar.tsx` [固定文件](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/Calendar.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/react-spectrum-740c6c5c/starters/tailwind/src/Calendar.tsx` [固定文件](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/starters/tailwind/src/Calendar.tsx)

</details>

<details>
<summary>agentskills/agentskills（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/agentskills-83021e2b/LICENSE` [固定文件](https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/LICENSE)

</details>

<details>
<summary>anthropics/claude-quickstarts（2 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/LICENSE` [固定文件](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/claude-quickstarts-4a4224bd/managed-agents/knowledge-wiki/README.md` [固定文件](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/README.md)

</details>

<details>
<summary>asg017/sqlite-vec（2 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/sqlite-vec-04d28bd2/ARCHITECTURE.md` [固定文件](https://github.com/asg017/sqlite-vec/blob/04d28bd21773981e2d266bbf6aa4efbd011eb4f6/ARCHITECTURE.md)
- `/home/wta/projects/huhu/temp/sources/pinned/sqlite-vec-04d28bd2/LICENSE-MIT` [固定文件](https://github.com/asg017/sqlite-vec/blob/04d28bd21773981e2d266bbf6aa4efbd011eb4f6/LICENSE-MIT)

</details>

<details>
<summary>basicmachines-co/basic-memory（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/mem-basicmachines-co-basic-memory-4ddb5947/README.md` [固定文件](https://github.com/basicmachines-co/basic-memory/blob/4ddb594706d3572f1a037c3deb67ad14ff3413b8/README.md)

</details>

<details>
<summary>billchurch/webssh2（2 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/webssh2-8dfb4fa5/DOCS/features/SFTP.md` [固定文件](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/DOCS/features/SFTP.md)
- `/home/wta/projects/huhu/temp/sources/pinned/webssh2-8dfb4fa5/app/services/ssh/ssh-service.ts` [固定文件](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/ssh/ssh-service.ts)

</details>

<details>
<summary>binaricat/Netcatty（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/netcatty-4b05b037/electron/bridges/sshBridge/startSession.cjs` [固定文件](https://github.com/binaricat/Netcatty/blob/4b05b03776f6506a86ca766062dc04f702e752f3/electron/bridges/sshBridge/startSession.cjs)

</details>

<details>
<summary>Eugeny/tabby（2 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/tabby-dc72f059/tabby-ssh/src/components/sshProfileSettings.component.pug` [固定文件](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-ssh/src/components/sshProfileSettings.component.pug)
- `/home/wta/projects/huhu/temp/sources/pinned/tabby-dc72f059/tabby-ssh/src/session/ssh.ts` [固定文件](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-ssh/src/session/ssh.ts)

</details>

<details>
<summary>getzep/graphiti（2 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/graphiti-343a7bb1/LICENSE` [固定文件](https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/graphiti-343a7bb1/graphiti_core/utils/maintenance/edge_operations.py` [固定文件](https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/graphiti_core/utils/maintenance/edge_operations.py)

</details>

<details>
<summary>herdrdev/herdr-app（10 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/new-menu/main.js` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/new-menu/main.js)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/terminals-bar/main.js` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/terminals-bar/main.js)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/terminals-pane/main.js` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/terminals-pane/main.js)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/defaults/mods/workspace-status/main.js` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/workspace-status/main.js)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/docs/commands.md` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/docs/commands.md)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src/hc.rs` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/hc.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src/links.rs` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/links.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src/mirror_sync.rs` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/mirror_sync.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src/terminal/drag_paths.rs` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/terminal/drag_paths.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-app-7cefd73b/src/window.rs` [固定文件](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/window.rs)

</details>

<details>
<summary>herdrdev/herdr-core（6 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/crates/herdr-core/src/paths.rs` [固定文件](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/paths.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/distribution/install.ps1` [固定文件](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/distribution/install.ps1)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/distribution/install.sh` [固定文件](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/distribution/install.sh)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/docs/commands.md` [固定文件](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/commands.md)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/docs/security.md` [固定文件](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/security.md)
- `/home/wta/projects/huhu/temp/sources/pinned/herdr-core-c0a21b93/schema/README.md` [固定文件](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/README.md)

</details>

<details>
<summary>johannesjo/super-productivity（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/super-productivity-718aed4c/src/app/features/tasks/task-list/task-list.component.html` [固定文件](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task-list/task-list.component.html)

</details>

<details>
<summary>letta-ai/letta-code（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/letta-code-1483609d/LICENSE` [固定文件](https://github.com/letta-ai/letta-code/blob/1483609d948e1de7de0f38e56113d6452e7d20ca/LICENSE)

</details>

<details>
<summary>liliMozi/openhanako（3 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/openhanako-9a6cabf8/LICENSE` [固定文件](https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/openhanako-9a6cabf8/lib/memory/compile.ts` [固定文件](https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/compile.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openhanako-9a6cabf8/lib/memory/fact-store.ts` [固定文件](https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/fact-store.ts)

</details>

<details>
<summary>NousResearch/hermes-agent（6 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/LICENSE` [固定文件](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/agent/redact.py` [固定文件](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/agent/redact.py)
- `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/persistence/sqlite/_schema_ddl.py` [固定文件](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/persistence/sqlite/_schema_ddl.py)
- `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/tools/memory_tool.py` [固定文件](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/memory_tool.py)
- `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/tools/skill_manager_tool.py` [固定文件](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/skill_manager_tool.py)
- `/home/wta/projects/huhu/temp/sources/pinned/hermes-agent-bc66a6e8/website/docs/user-guide/features/memory.md` [固定文件](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/website/docs/user-guide/features/memory.md)

</details>

<details>
<summary>openai/codex（9 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/LICENSE` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/ext/memories/templates/memories/read_path.md` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/ext/memories/templates/memories/read_path.md)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/README.md` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/README.md)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/read/src/citations.rs` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/read/src/citations.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/read/src/usage.rs` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/read/src/usage.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/write/src/workspace.rs` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/src/workspace.rs)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/write/templates/memories/consolidation.md` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/templates/memories/consolidation.md)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/memories/write/templates/memories/stage_one_system.md` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/templates/memories/stage_one_system.md)
- `/home/wta/projects/huhu/temp/sources/pinned/codex-dfd76bb7/codex-rs/state/memory_migrations/0001_memories.sql` [固定文件](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/state/memory_migrations/0001_memories.sql)

</details>

<details>
<summary>openclaw/openclaw（27 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/LICENSE` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/concepts/active-memory.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/active-memory.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/concepts/dreaming.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/dreaming.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/concepts/memory-architecture.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-architecture.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/concepts/memory-provenance.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-provenance.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/concepts/memory-search.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-search.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/concepts/standing-intents.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/standing-intents.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/concepts/user-model.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/user-model.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/docs/plugins/memory-wiki.md` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/plugins/memory-wiki.md)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/dreaming-consolidation.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/dreaming-consolidation.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/dreaming-phases.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/dreaming-phases.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/memory-budget.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-budget.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/memory-entry-origins.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-entry-origins.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/memory-forget-content.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-forget-content.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/memory/hybrid.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory/hybrid.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/memory/mmr.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory/mmr.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/memory/temporal-decay.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory/temporal-decay.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-core/src/session-ingestion.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/session-ingestion.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/apply.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/apply.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/claim-health.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/claim-health.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/compile.scan-cache.test.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/compile.scan-cache.test.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/compiled-cache.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/compiled-cache.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/ingest.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/ingest.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/lint.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/lint.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/source-sync-state.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/source-sync-state.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/source-sync.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/source-sync.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/openclaw-e26ccfeb/extensions/memory-wiki/src/tool.ts` [固定文件](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/tool.ts)

</details>

<details>
<summary>pingdotgg/t3code（3 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/t3code-213cd2e0/apps/web/src/components/PersistentThreadTerminals.tsx` [固定文件](https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/components/PersistentThreadTerminals.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/t3code-213cd2e0/apps/web/src/components/ThreadTerminalDrawer.tsx` [固定文件](https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/components/ThreadTerminalDrawer.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/t3code-213cd2e0/docs/user/remote-access.md` [固定文件](https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/docs/user/remote-access.md)

</details>

<details>
<summary>saaangxy/HomiBook（6 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/pages/AccountsPage.tsx` [固定文件](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/AccountsPage.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/pages/BudgetsPage.tsx` [固定文件](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/BudgetsPage.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/pages/CalendarPage.tsx` [固定文件](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/CalendarPage.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/pages/HomePage.tsx` [固定文件](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/HomePage.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/pages/RecordsPage.tsx` [固定文件](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/RecordsPage.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/homibook-5d3d7171/frontend/src/pages/RecurringTransactionsPage.tsx` [固定文件](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/RecurringTransactionsPage.tsx)

</details>

<details>
<summary>samanhappy/mcphub（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/mcphub-f4aad3de/frontend/src/components/ToolPolicyPanel.tsx` [固定文件](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ToolPolicyPanel.tsx)

</details>

<details>
<summary>stablyai/orca（4 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/orca-cc18af50/src/renderer/src/components/pane-resize/PaneSplitResizeHandle.tsx` [固定文件](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/pane-resize/PaneSplitResizeHandle.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/orca-cc18af50/src/renderer/src/components/tab-group/retained-pane/RetainedPaneHost.tsx` [固定文件](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/tab-group/retained-pane/RetainedPaneHost.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/orca-cc18af50/src/renderer/src/components/terminal-pane/pty-connection/output/replay-data-drain.ts` [固定文件](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/terminal-pane/pty-connection/output/replay-data-drain.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/orca-cc18af50/src/shared/workspace-layout/tab-groups/tab-group-layout-tree.ts` [固定文件](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/shared/workspace-layout/tab-groups/tab-group-layout-tree.ts)

</details>

<details>
<summary>Tencent/WeKnora（14 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/LICENSE` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/agent/tools/wiki_tools.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/agent/tools/wiki_tools.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/admin.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/admin.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/consolidate.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/consolidate.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/extract.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/extract.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/lexical.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/lexical.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/scope.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/scope.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/search.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/search.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/memory/vector.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/vector.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/wiki_ingest.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_ingest.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/internal/application/service/wiki_lint.go` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_lint.go)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/migrations/sqlite/000015_memory_consistency.up.sql` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/migrations/sqlite/000015_memory_consistency.up.sql)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/website-docs/03-features/14-wiki.md` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/website-docs/03-features/14-wiki.md)
- `/home/wta/projects/huhu/temp/sources/pinned/weknora-c3786353/website-docs/03-features/23-memory.md` [固定文件](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/website-docs/03-features/23-memory.md)

</details>

<details>
<summary>Termix-SSH/Termix（4 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/packaging/appstore/screenshots/en-US/02-terminal.png` [固定文件](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/02-terminal.png)
- `/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/packaging/appstore/screenshots/en-US/03-split.png` [固定文件](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/03-split.png)
- `/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/packaging/appstore/screenshots/en-US/04-hosts.png` [固定文件](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/04-hosts.png)
- `/home/wta/projects/huhu/temp/sources/pinned/termix-c43f799d/packaging/appstore/screenshots/en-US/05-manage.png` [固定文件](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/05-manage.png)

</details>

<details>
<summary>tobi/qmd（4 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/qmd-8be0c423/LICENSE` [固定文件](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/LICENSE)
- `/home/wta/projects/huhu/temp/sources/pinned/qmd-8be0c423/README.md` [固定文件](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/README.md)
- `/home/wta/projects/huhu/temp/sources/pinned/qmd-8be0c423/src/db.ts` [固定文件](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/db.ts)
- `/home/wta/projects/huhu/temp/sources/pinned/qmd-8be0c423/src/vec-layout.ts` [固定文件](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/vec-layout.ts)

</details>

<details>
<summary>volcengine/OpenViking（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/openviking-1e21e539/LICENSE` [固定文件](https://github.com/volcengine/OpenViking/blob/1e21e5396eeef334c29b5c31035a93668b84f8df/LICENSE)

</details>

<details>
<summary>zhihui-hu/one-mail（4 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src/components/account/account-list.tsx` [固定文件](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/account/account-list.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src/components/account/add-account-dialog.tsx` [固定文件](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/account/add-account-dialog.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src/components/conversations/conversation-workspace/global-search-dialog.tsx` [固定文件](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/conversations/conversation-workspace/global-search-dialog.tsx)
- `/home/wta/projects/huhu/temp/sources/pinned/one-mail-d1be24d5/src/components/conversations/conversation-workspace/index.tsx` [固定文件](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/conversations/conversation-workspace/index.tsx)

</details>

<details>
<summary>ZingerLittleBee/Heeler（1 个文件）</summary>

- `/home/wta/projects/huhu/temp/sources/pinned/heeler-48708788/README.md` [固定文件](https://github.com/ZingerLittleBee/Heeler/blob/487087882e7464a3c408a625cc8c4cc16d46eafd/README.md)

</details>


## 最新检出与冻结版本

2026-11-30（台北）逐库同步后，于 16:16 再次通过官方 Git 读取全部默认分支，纳入期间新到的提交。两列提交均可点开查看完整 40 位 SHA。“选定文件”含规格及台账引用的额外实现、测试或说明，按本机固定副本与该提交的 Git blob 核对，成组目录另按上表计数。

| 官方仓库 | 本机默认分支检出 | 分支与同步提交 | 实施冻结提交 | 选定文件 |
| --- | --- | --- | --- | ---: |
| adobe/react-spectrum | `/home/wta/projects/huhu/temp/sources/react-spectrum-latest` | `main` [aadf9e27c0](https://github.com/adobe/react-spectrum/commit/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2) | [740c6c5c4a](https://github.com/adobe/react-spectrum/commit/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc) | 7 |
| agentskills/agentskills | `/home/wta/projects/huhu/temp/sources/agentskills` | `main` [83021e2be4](https://github.com/agentskills/agentskills/commit/83021e2be457a9b6679148719c1f6074f0ad975e) | [83021e2be4](https://github.com/agentskills/agentskills/commit/83021e2be457a9b6679148719c1f6074f0ad975e) | 2 |
| anthropics/claude-quickstarts | `/home/wta/projects/huhu/temp/sources/claude-quickstarts` | `main` [4a4224bdf0](https://github.com/anthropics/claude-quickstarts/commit/4a4224bdf0e9cfb3332167b69c90457403813625) | [4a4224bdf0](https://github.com/anthropics/claude-quickstarts/commit/4a4224bdf0e9cfb3332167b69c90457403813625) | 7 |
| asg017/sqlite-vec | `/home/wta/projects/huhu/temp/sources/sqlite-vec` | `main` [04d28bd217](https://github.com/asg017/sqlite-vec/commit/04d28bd21773981e2d266bbf6aa4efbd011eb4f6) | [04d28bd217](https://github.com/asg017/sqlite-vec/commit/04d28bd21773981e2d266bbf6aa4efbd011eb4f6) | 4 |
| basicmachines-co/basic-memory | `/home/wta/projects/huhu/temp/sources/mem-basicmachines-co-basic-memory-latest` | `main` [27ac74c3ab](https://github.com/basicmachines-co/basic-memory/commit/27ac74c3abe68cab9d2d0dafd39918db04cf7edb) | [4ddb594706](https://github.com/basicmachines-co/basic-memory/commit/4ddb594706d3572f1a037c3deb67ad14ff3413b8) | 2 |
| billchurch/webssh2 | `/home/wta/projects/huhu/temp/sources/webssh2` | `main` [8dfb4fa5cd](https://github.com/billchurch/webssh2/commit/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393) | [8dfb4fa5cd](https://github.com/billchurch/webssh2/commit/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393) | 3 |
| binaricat/Netcatty | `/home/wta/projects/huhu/temp/sources/netcatty` | `main` [9d579c10ff](https://github.com/binaricat/Netcatty/commit/9d579c10ff1895dc6065f95be3b11a5555b59ab7) | [4b05b03776](https://github.com/binaricat/Netcatty/commit/4b05b03776f6506a86ca766062dc04f702e752f3) | 2 |
| electerm/electerm | `/home/wta/projects/huhu/temp/sources/electerm` | `master` [43ba6c79b4](https://github.com/electerm/electerm/commit/43ba6c79b4517da9e492527fa2406f4c8a49f1b3) | [d08c116248](https://github.com/electerm/electerm/commit/d08c116248b744b77310d874240edb18505a9bd6) | 1 |
| Eugeny/tabby | `/home/wta/projects/huhu/temp/sources/tabby` | `master` [dc72f05941](https://github.com/Eugeny/tabby/commit/dc72f059410a5dd51bfd9ca40242abc9d04579ec) | [dc72f05941](https://github.com/Eugeny/tabby/commit/dc72f059410a5dd51bfd9ca40242abc9d04579ec) | 3 |
| getzep/graphiti | `/home/wta/projects/huhu/temp/sources/mem-getzep-graphiti` | `main` [343a7bb1fa](https://github.com/getzep/graphiti/commit/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e) | [343a7bb1fa](https://github.com/getzep/graphiti/commit/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e) | 3 |
| herdrdev/herdr-app | `/home/wta/projects/huhu/temp/sources/herdr-app-latest` | `master` [f1669660ad](https://github.com/herdrdev/herdr-app/commit/f1669660ad4449dd26d99846a347b5d03b118abd) | [7cefd73be2](https://github.com/herdrdev/herdr-app/commit/7cefd73be2560d98ebe758cd2e9019ca22e611b1) | 26 |
| herdrdev/herdr-core | `/home/wta/projects/huhu/temp/sources/herdr-core-latest` | `master` [779b86394f](https://github.com/herdrdev/herdr-core/commit/779b86394f304f4b433b4db6ac9218005754857a) | [c0a21b9387](https://github.com/herdrdev/herdr-core/commit/c0a21b938794657b4a1a02325d220c349630ef8d) | 9 |
| inkeep/open-knowledge | `/home/wta/projects/huhu/temp/sources/open-knowledge-latest` | `main` [097499f376](https://github.com/inkeep/open-knowledge/commit/097499f376a521a4c991fefae153a5086817c51b) | [44a2e0a6ac](https://github.com/inkeep/open-knowledge/commit/44a2e0a6acce5952da0764746e3693fded5025b4) | 2 |
| johannesjo/super-productivity | `/home/wta/projects/huhu/temp/sources/super-productivity-latest` | `master` [718aed4ce8](https://github.com/johannesjo/super-productivity/commit/718aed4ce834705deb990a51e70785a87f2f3d76) | [718aed4ce8](https://github.com/johannesjo/super-productivity/commit/718aed4ce834705deb990a51e70785a87f2f3d76) | 3 |
| letta-ai/letta-code | `/home/wta/projects/huhu/temp/sources/letta-code` | `main` [312edd05f0](https://github.com/letta-ai/letta-code/commit/312edd05f0d084db69497e09e182f181398d9f3d) | [1483609d94](https://github.com/letta-ai/letta-code/commit/1483609d948e1de7de0f38e56113d6452e7d20ca) | 2 |
| liliMozi/openhanako | `/home/wta/projects/huhu/temp/sources/mem-lilimozi-openhanako` | `main` [9a6cabf8c5](https://github.com/liliMozi/openhanako/commit/9a6cabf8c513db5edc6cf8179a538c9075885c6e) | [9a6cabf8c5](https://github.com/liliMozi/openhanako/commit/9a6cabf8c513db5edc6cf8179a538c9075885c6e) | 5 |
| mscdex/ssh2 | `/home/wta/projects/huhu/temp/sources/ssh2` | `master` [320c624f2d](https://github.com/mscdex/ssh2/commit/320c624f2d998bf689d56dfa430d7f47e9b95540) | [6b10d5e721](https://github.com/mscdex/ssh2/commit/6b10d5e721304a5ff1403c8533d641cb0ecd4607) | 3 |
| NousResearch/hermes-agent | `/home/wta/projects/huhu/temp/sources/mem-nousresearch-hermes-agent` | `main` [4c7beadc84](https://github.com/NousResearch/hermes-agent/commit/4c7beadc849d625600e136c9ad5bf12d4210345d) | [bc66a6e86b](https://github.com/NousResearch/hermes-agent/commit/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3) | 10 |
| openai/codex | `/home/wta/projects/huhu/temp/sources/mem-openai-codex` | `main` [39e7013b3f](https://github.com/openai/codex/commit/39e7013b3fe7639f6f64e5dd3c0f9ed16729dc4c) | [dfd76bb740](https://github.com/openai/codex/commit/dfd76bb740dbe54d1e8015245d9758ba5debfad5) | 13 |
| openclaw/openclaw | `/home/wta/projects/huhu/temp/sources/mem-openclaw-openclaw` | `main` [fa4f0c5342](https://github.com/openclaw/openclaw/commit/fa4f0c53420ad576cddd8047cd30324adde195cc) | [e26ccfebf0](https://github.com/openclaw/openclaw/commit/e26ccfebf07ccf00406cb675273f364febb7ef2a) | 29 |
| pingdotgg/t3code | `/home/wta/projects/huhu/temp/sources/t3code-latest` | `main` [9c5dea3b06](https://github.com/pingdotgg/t3code/commit/9c5dea3b06f06f9882537fff85c97566fbf15892) | [213cd2e025](https://github.com/pingdotgg/t3code/commit/213cd2e025cedc4a94b197105a016fb6dbe095f7) | 5 |
| saaangxy/HomiBook | `/home/wta/projects/huhu/temp/sources/HomiBook-latest` | `main` [5f477bb968](https://github.com/saaangxy/HomiBook/commit/5f477bb96859c86c1c9fb9826ce16c066c220cc9) | [5d3d71713d](https://github.com/saaangxy/HomiBook/commit/5d3d71713de805c95245378408b73f101f69659a) | 9 |
| samanhappy/mcphub | `/home/wta/projects/huhu/temp/sources/mcphub-latest` | `main` [90002d42ff](https://github.com/samanhappy/mcphub/commit/90002d42ffcd81f2cc56b4689d41a255998f2e5d) | [f4aad3de18](https://github.com/samanhappy/mcphub/commit/f4aad3de1857385b234887bb46f81fbc2fbf8816) | 4 |
| stablyai/orca | `/home/wta/projects/huhu/temp/sources/orca-latest` | `main` [33751fd037](https://github.com/stablyai/orca/commit/33751fd037a7df75974c99f4668d27ea51c11bdc) | [cc18af50fe](https://github.com/stablyai/orca/commit/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a) | 6 |
| steelbrain/node-ssh | `/home/wta/projects/huhu/temp/sources/node-ssh` | `main` [4ebbb2752f](https://github.com/steelbrain/node-ssh/commit/4ebbb2752f6570df7a714dfac3e8c4d2698530b4) | [4ebbb2752f](https://github.com/steelbrain/node-ssh/commit/4ebbb2752f6570df7a714dfac3e8c4d2698530b4) | 1 |
| t8y2/motty | `/home/wta/projects/huhu/temp/sources/motty` | `main` [a0d2953ef6](https://github.com/t8y2/motty/commit/a0d2953ef6e9bfc9d3098294c97991bd0e45d3c9) | [2daa9db582](https://github.com/t8y2/motty/commit/2daa9db582e16edf60a60b7ada26f47f808f973c) | 1 |
| Tencent/WeKnora | `/home/wta/projects/huhu/temp/sources/mem-tencent-weknora` | `main` [a33076802b](https://github.com/Tencent/WeKnora/commit/a33076802b6932168a515c6e3ee0332d7b55e7e4) | [c3786353b7](https://github.com/Tencent/WeKnora/commit/c3786353b79b0541ebd5c37b40b6fbd905053ef6) | 18 |
| Termix-SSH/Plugin-File-Manager | `/home/wta/projects/huhu/temp/sources/termix-file-manager` | `main` [5ce2d165cf](https://github.com/Termix-SSH/Plugin-File-Manager/commit/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf) | [5ce2d165cf](https://github.com/Termix-SSH/Plugin-File-Manager/commit/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf) | 3 |
| Termix-SSH/Plugin-SSH-Terminal | `/home/wta/projects/huhu/temp/sources/termix-ssh-terminal` | `main` [da41a27a28](https://github.com/Termix-SSH/Plugin-SSH-Terminal/commit/da41a27a28f68d019a7c826ee72cfd24dbad4ccd) | [da41a27a28](https://github.com/Termix-SSH/Plugin-SSH-Terminal/commit/da41a27a28f68d019a7c826ee72cfd24dbad4ccd) | 2 |
| Termix-SSH/Plugin-Tunnels | `/home/wta/projects/huhu/temp/sources/termix-tunnels` | `main` [9e5bad65e2](https://github.com/Termix-SSH/Plugin-Tunnels/commit/9e5bad65e28678a1fcb64d95515d376bf7742180) | [9e5bad65e2](https://github.com/Termix-SSH/Plugin-Tunnels/commit/9e5bad65e28678a1fcb64d95515d376bf7742180) | 3 |
| Termix-SSH/Termix | `/home/wta/projects/huhu/temp/sources/termix` | `main` [c43f799d72](https://github.com/Termix-SSH/Termix/commit/c43f799d72db2253b24568cc581cf95b8a7a18c3) | [c43f799d72](https://github.com/Termix-SSH/Termix/commit/c43f799d72db2253b24568cc581cf95b8a7a18c3) | 9 |
| theophilusx/ssh2-sftp-client | `/home/wta/projects/huhu/temp/sources/ssh2-sftp-client` | `master` [5b3df8d58d](https://github.com/theophilusx/ssh2-sftp-client/commit/5b3df8d58d340cf765cfe901ff7dccf9584387ee) | [5b3df8d58d](https://github.com/theophilusx/ssh2-sftp-client/commit/5b3df8d58d340cf765cfe901ff7dccf9584387ee) | 2 |
| tobi/qmd | `/home/wta/projects/huhu/temp/sources/mem-tobi-qmd` | `main` [8be0c42395](https://github.com/tobi/qmd/commit/8be0c42395c02ff73bce6d6c2e67d7905b0a771c) | [8be0c42395](https://github.com/tobi/qmd/commit/8be0c42395c02ff73bce6d6c2e67d7905b0a771c) | 6 |
| volcengine/OpenViking | `/home/wta/projects/huhu/temp/sources/openviking` | `main` [585e854831](https://github.com/volcengine/OpenViking/commit/585e854831b689f44afa8510bfc671617912838f) | [1e21e5396e](https://github.com/volcengine/OpenViking/commit/1e21e5396eeef334c29b5c31035a93668b84f8df) | 2 |
| zhihui-hu/one-mail | `/home/wta/projects/huhu/temp/sources/one-mail-latest` | `main` [d1be24d5bb](https://github.com/zhihui-hu/one-mail/commit/d1be24d5bb83c2da7123b167f119d5abd169b0af) | [d1be24d5bb](https://github.com/zhihui-hu/one-mail/commit/d1be24d5bb83c2da7123b167f119d5abd169b0af) | 7 |
| ZingerLittleBee/Heeler | `/home/wta/projects/huhu/temp/sources/heeler` | `main` [d0d5f8aac2](https://github.com/ZingerLittleBee/Heeler/commit/d0d5f8aac2f6b839b2b88d4452e488f486b630f0) | [487087882e](https://github.com/ZingerLittleBee/Heeler/commit/487087882e7464a3c408a625cc8c4cc16d46eafd) | 3 |

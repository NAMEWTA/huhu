# 分支事实与复用决策

## 2026-12-29 重新核对

主检出 `integrate/workbench-completion-20261226`。起点 `ba45e6479e74d5213895e63fb54f1e7808dcd821` 相对原产品锚点 `8a90cb28be62fd5de1846eeccea5b4af8ce78df1` 执行 `git diff --shortstat`（限定 apps、plugins、packages、tests）有 595 个文件变化。其他工作继续写入。复核到 `db94c82c099f5eab11a25876d7d3e957686adb6a`，追加检查技能安装和知识库历史相关变更。10 份内置插件描述符仍合计 684 项，HomeCLI 113、Tasks 65、MCP 27。以下只记录对此次规划有影响的变化。

| 入口 | 核对到的实现 | 对此次规划的影响 |
| --- | --- | --- |
| C1 工作区与终端 | `engine/workbench-agents.ts` 已有 `project`、`ownsTerminal`、外部归属和受限接管。`shared/workbench-agents.ts` 已有树与未读完成。`launch-binding.ts`、`target-workspaces.ts` 和 `terminal-bridge.ts` 已校验保留结果与远端代际 | [工作区、协议与输入](../2026-12-27-homecli-unified-ai-herdr-substrate/design.md#影响与复用)接在现有基础上。继续区分布局已保存与保留状态待核对。宿主 `hc-host-runtime.ts` 已有显式准备、安装及更新逻辑，单纯查询不触发这些操作 |
| C1 事件和模式 | 本机 `hc 0.1.23` 的[手册和 OpenRPC 摘要](../2026-12-27-homecli-unified-ai-herdr-substrate/design.md#本机协议核对)。[文件协作](../2026-12-27-homecli-unified-ai-herdr-substrate/collaboration.md)对照用户指定的 skills-hub `183cd3a15`，仓库技能与外部技能正文及四份资产的 SHA-256 分别相同 | 保留已有订阅、原生历史与 HC 模板。新增模式和进度均为设计，未启动真实任务或创建主题。Orca 与 Alma 的固定来源见 C1 设计 |
| C1 定时提示词 | `workbench-plans.ts` 按 Space 和 `occurrence.operationRef` 发起启动，再经 `index.ts` 的 `inspectPromptLaunch` 返回 `homecli-session` | T05 负责原工作区交互行为，T04 只做有界单轮。403 不切换目标，保护 C3 的失败游标 |
| C2 CLI 与技能 | `apps/cli/src/main.ts` 的离线指南已延迟导入。`apps/engine/src/bundled-skills.ts` 的 `syncBundledSkills` 使用 `install-bundled-skill` 操作记录，Windows 新目录有创建优化 | 停止自动写入时保留离线轻量启动、未决写入的诊断和其他调用方依赖的通用 Vault 事务。用户目录和本机自定义模式不清理 |
| C3 来源 | `plugins/notes/src/engine/knowledge/{documents,forget,jobs,memory,publication}.ts` 较原锚点有变化。现有原生转录可能把回告归入 user | 清旧依当前文件和调用方重核。新形成仅消费过滤后的授权来源，不能抓取主题目录或读屏当用户事实 |
| C4 任务 | `TaskEditorCreate.tsx`、`TaskExecutionFields.tsx`、`detail-draft.ts` 以及派发、过期完成与前置回执测试已更新。已有 `graph-layout.ts`、`graph-scene.ts` 和 `TaskGraphView.tsx` | 保留时间输入完成再提交、过期拒绝后刷新和建单回读。C1 复用图布局方法，C4 只记录根运行里程碑 |
| C5 手机 | `packages/kernel/src/server/ws-workbench.ts` 已区分事件和终端授权，`plugins/homecli/src/engine/terminal-bridge.ts` 有降级旁观与控制者释放 | 通过受限设备入口复用现有鉴权和租约。手机额外只取主题摘要及原问题，不新增终端或凭据通道 |

以下为 12 月 27 日的原观察，保留以追溯原票。后续切换以最新检出和差异复核为准。

## 观察范围

2026-12-27 在主检出开始时为 `integrate/workbench-completion-20261226`，HEAD `8a90cb28be62fd5de1846eeccea5b4af8ce78df1`。已有上一批交付文档改动，未纳入本轮。旧规划引用的 `ea1aabcba` 到本次产品基线有 471 个文件变化，包含知识库文件树、授权、共享样式和回归用例。

工作期间主检出经 `494032142` 切换到 `feat/delivery-ci-shard-hosts-20261226`，复核至 `1b0c84e2c45dad9a29e279379c4f185e084c5fad`。对 `apps plugins packages tests` 执行 `git diff --shortstat 8a90cb28b HEAD -- apps plugins packages tests` 结果为空。成员引用前者作为产品锚点。接手先看 `git status --short --branch` 和 `git rev-parse HEAD`，若有新差异只重查受影响文件及调用方。严禁把其他会话的未提交工作、已有本地提交或运行状态作为本批交付。

## 已有入口与目标的差距

路径均相对仓库根。以下为源码核对，产品测试尚未执行。完整新增文件和定向入口见[逐票索引](plan.md)。

| 归属 | 核对到的当前实现 | 计划修正与保留 |
| --- | --- | --- |
| C0.01/11 | 主栏用 `WindowTitleBar` 装配 `ShellTabs`、通知、资料库与全局动作。知识库另有文档标签。旧截图空行需在当前分支复现。 现版 `section-nav-button` 在 `.shell-module-row` 内，与 `ModuleSidebar` 同级。`.hu-nav-heading` 由侧栏组件渲染。旧截图标注的是左侧栏标题行末端的目标位置。 | `window-title-bar.css` 与 `module-navigation.css` 分别影响顶栏和导航，`shell.css` 是导入清单。S1 先复现，已满足时只补断言。S11 保留窄屏抽屉和焦点 |
| C0.02/03 | `settings/HostAccessPage.tsx`、`gateway/SshHostGrants.tsx` 和 `plugins/mcp/src/ui/McpSourcesPanel.tsx` | 网页监听与 C5 独立，SSH 与来源授权分开，旧 MCP 首页不作为最终入口 |
| C0.04 | `apps/engine/src/module-credential-host.ts` 已有 `VaultCredentialProtection`，`apps/engine/test/module-credential-host.test.ts` 有临时库保护验证 | 作废旧系统密钥方案，只追邮箱验证成功后保存和回读，不改用户外部凭据 |
| C0.05/07 | `plugins/notes/src/engine/service.ts` 的 create/attach 已处理模板、显式 body、同名去重与受保护路径；`core.css` 仍有通用表单规则 | 新建默认状态不覆盖模板。改命名只限新增指定来源。原文件不批改。保留预览、剪贴板降级与 Web 文件导入 |
| C0.06/09/10 | `plugins/ledger/src/engine/import-parsers.ts` 有微信 XLSX 和支付宝解析，`ui/ReportCharts.tsx` 与 `ImportWizard.tsx` 已有；SSH 用 `HostSidebar.tsx` | 从现有解析器和向导补缺口，严防重复流水。远程连接仍是独立 SSH 工作台 |
| C0.08/C1 | `packages/ui/src/components/TerminalView.tsx` 使用 FitAddon，隐藏时保留网格；`packages/herdr-client/src/{client,frames,herdr-core}.ts` 与四套受控驱动已经存在 | 复用 `plugins/homecli/src/engine/{dispatch,execution-receipts,session-store,hc-machines,project-worktrees}.ts`。外部自动化目前在 `plugins/automations/src/engine/workbench-plans.ts` 使用 `homecli.promptSessions`，和服务发布同批替换 |
| C2 | `packages/kernel/src/{exposure,mcp,gateway-tokens}.ts`、`server/task-mcp.ts`、`apps/engine/src/{boot-vault,bundled-skills}.ts`、`apps/cli/src/{main,connect,commands/call}.ts` | 有按主体过滤和本机控制，不能把声明数当成工具开放数。现在开库会写随包技能。切换时保留离线可读、命令输入、传输续接和诊断。现有 mcp 默认开启，目标 external-mcp 默认关闭 |
| C3 | `plugins/notes/src/engine/{knowledge,wiki}`、`packages/kernel/src/model-transport.ts`、`apps/engine/src/builtin-engine-registry.ts` 有旧知识及备份接线。[T01](../2026-12-27-standalone-long-term-memory-plugin/tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md) 区分旧领域 46 项与现存 43 项普通能力 | 清旧连同备份、自动化、版本历史与说明；记忆插件和 homecli.ai 尚待实现。保留日记、档案与编辑器能力 |
| C4 | `packages/contracts/src/kinds/task.ts`、`plugins/tasks/src/engine/{dispatch,task-recovery,receipt-inbox,github-sources,result-delivery}.ts` 与 `packages/workbench-app/src/workbench.tsx` 是现有入口 | [65 项能力的行为映射](../2026-12-27-tasks-omni-inbox-issue-console-refactor/capabilities.md)覆盖 11 项 GitHub、2 项邮件及 52 项其余声明。task v3 双状态到 v4；既有提醒、依赖、日历、渠道、工作台部件、深链和回执都需映射，不能用数量目标替代行为验收 |
| C5 | `apps/desktop/src/main/index.ts` 的 `window-all-closed`、`before-quit` 与 `engine-supervisor.ts`，`packages/kernel/src/server/{transfer-http,ws-workbench}.ts` | 现有非 macOS 关窗默认退出，新增可选驻留。网页 key 已有独立 signal，设备另建绑定。传输路径是 `/api/v1/transfers/:handle`。详见[逐端核对](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/design.md) |

对十个 `plugins/*/huhu-plugin.json` 的 `contributes.capabilities.length` 求和为 684，含 tasks 65、homecli 113、mcp 27。此数不含内核，和按主体动态发现的工具数分开。`git ls-files plugins/tasks/src` 有 151 个文件，`src/engine/dispatch*.ts` 有 10 个。实现时逐个核对描述符、处理器、实际调用者、权限、测试和手册。旧文档行号与文件数只能作线索。

## 固定复用来源

按现有 HUHU 实现、`temp/sources/orca`、已装依赖、同机 Alma 与 Multica、用户指定的公开 Orbis 源码核对。参考代码没有写入产品。

- C0 终端对照 Orca [稳定单元格](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/lib/pane-manager/terminal-fit/terminal-stable-cell-fit-addon.ts)和[同步输出](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/shared/terminal/protocol/escape/terminal-synchronized-output-scan.ts)。C2 采用[按需读取主题](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/cli/skills/skill-guide-get.ts)与[主机过滤](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/cli/skills/skill-guide-host-gate.ts)，不引入自动写库。
- C1 对照 Alma [投递](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/server-go/internal/herdr/submit.go)与[休眠](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/server-go/internal/herdr/sleep.go)，保留 HUHU 原生回执所有权。C3 对照[形成](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/memory-service.ts)与[巩固](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/memory-sleep-service.ts)，生成与调度改接 HUHU 内部服务。
- C4 参考 Multica [回合结清](https://github.com/multica-ai/multica/blob/62f5ebd493922ad107841ee5450c149d7f3d009a/server/cmd/server/notification_turn_settlement.go)和[暂缓处理](https://github.com/multica-ai/multica/blob/62f5ebd493922ad107841ee5450c149d7f3d009a/server/internal/handler/inbox_snooze.go)，落到 HUHU 每库文件和查询时刻。
- C5 的 [Alma 各端与 Orbis 对照](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/design.md)含 Android 配对、Kotlin 连接、iOS 生命周期、共享账本、桌面入口、宿主应答、断线与单测样本。仅借用职责划分、弱网体验和测试方式，HUHU 的工作台接口、设备授权和目录约定不变。

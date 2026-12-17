# 2026-12-16 工作台 UX 全面改造与受控派发交付证据（v0.0.8）

- **Change 目录**：`.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/`
- **设计基线提交**：`93ad02760b728577cff26bc57c62679968165d89`（原型 SHA-256 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`，Q1–Q6 与原型均于 2026-12-16 经用户确认）
- **候选版本**：`0.0.7` → `0.0.8`（附注标签 `v0.0.8`）
- **开发团队模式**：`huhu-development-gpt.md`（Lead 主会话 + `tools-herdr-core` 并行 Codex `gpt-6.3-astra` `high` 实施者 `t1g1`–`t1g5` + 独立 Codex `gpt-6.3-astra` `medium` 差异审查员 `t1g6`；全部临时 worker 已回收）

2026-12-16 归档复核。[实现提交](https://github.com/NAMEWTA/huhu/commit/0ab3f4b0561c5dcb68160c08942d1e4143b787f5)已推送，附注标签 `v0.0.8` 解引用到该提交。**发行工作流失败，发布作业跳过。** 归档范围为已提交的实现与历史记录。未通过的项目见[远端结果](#ci)。

## 1. 全 19 张票据交付汇总

票号链接到按原始执行记录补录的同名报告。每份报告列出对应的实施回执、定向测试与限制。[原型回执](../../../../../tools/herdr-core/2026-12-16-workbench-ux-overhaul/t1g0/report01.md)对应初版，最终确认以[确认记录](prototype-review.md#confirmation)为准。

| 票据 | 负责终端 | 核心落地内容 |
|---|---|---|
| [01](evidences/01-surface.md) 共享排版、时间与抽屉基座 | `t1g1` (`report01.md`) | Orca 克制字阶（`tokens.css` 与 22 份组件样式）、`@huhu/ui/vault-time`（`formatVaultInstant` / `isValidVaultTimeZone` / `isLaterDstOverlap`）、共享 `Disclosure` 组件（替换 `Dialog.tsx:322`）、`SlideDrawer` 40px 桌面窗控安全区 |
| [02](evidences/02-create.md) 全局快捷新建与整删 Inbox | `t1g3` (`report02.md`) + `t1g1` (`report03.md`) | 顶栏右上角向下展开 `FloatingActionMenu`（含 Popover API 特性检测回退）、移除首页右下浮球与重复入口、笔记新增「速记收集」（`quick-note`）内置模板与 Q5 `Mod+Shift+N` 重绑；分离 `CommentFrontmatterSchema` 至 `comment.ts` 后零兼容整删 `plugins/inbox` 19 个文件与全仓 153 处引用，并删除废弃 `DisclosureSummary`；保留 `TaskReceiptInbox`、IMAP `INBOX` 与 Home CLI `SessionBrowser` |
| [03](evidences/03-readiness.md) 移除任务 `startAt` 与 `order` UI | `t1g2` (`report02.md`) | 全链移除 `TaskStartAtSchema` 与 `startAt` 字段及 CLI `--start-at`，移除编辑器排序数值输入并保留内部 `order` 排序与 Agent `availableAt` |
| [04](evidences/04-task-edit.md) 任务执行方式置顶、自动保存与依赖卡 | `t1g2` (`report03.md`) | 执行方式置顶分段切换、失焦串行自动保存（`detail-draft.ts` + IME 组合保护 + `flushTaskDetail` + 冲突保留草稿）、描述下方依赖关系卡、移除「▶ 更多信息（源文件）」、`TaskGraphView` 改用 `Disclosure` |
| [05](evidences/05-reminders.md) 顶部提醒弹出列表与周期提醒 | `t1g2` (`report03.md`) | 移除详情底部提醒大块编辑器，顶部属性行锚定 Popover 列出全部游标提醒，开放 Q4 每日/每周周期提醒（含秋季夏令时重叠较晚时刻校验），`AutomationPlanFields` 与 `schedule-summary` 统一接入 `@huhu/ui/vault-time` |
| [06](evidences/06-target.md) Agent/模型同排与 Q1 临时目录授权 | `t1g4` (`report02.md`) | `TaskEditor` 并排 CLI 与模型、过滤已删除远端机器候选；`tasks.dispatch.directory` 与 `SpaceStore` 实现任务专属只读临时目录（`space-task<32hex>`），命中已有 Space 自动复用、否则不污染常用空间列表 |
| [07](evidences/07-health.md) 任务执行卡极简与健康中心十项容量 | `t1g4` (`report02.md`) | `TaskDispatchPanel` 移除十项资源大卡改留健康中心入口，`TaskFollowUp` 与健康日志统一 `formatVaultInstant`；`HealthModule` 按库与插件启停隔离展示十项派遣容量并保留刷新失败旧值 |
| [08](evidences/08-sessions.md) Home CLI 双行头部、右侧抽屉与真实关闭 | `t1g1` (`report02.md`) | 36px Space 栏 + 34px 标签栏、右侧共享宽度的可拖宽工具抽屉（220–560px，窄屏覆盖）；删除 `WorkspaceCloseDialog`、`ParkedWorkspaceNotice` 与未放置预览条；按代际核实终止并收敛布局（含未送达停止 `NOT_FOUND` 清理与异标签不阻塞），外部终端默认只读并提供 `homecli.sessions.takeover` 显式接管；清理 4 处 `<details>` |
| [09](evidences/09-codex.md) 统一受控派发契约与 Codex 修复 | `t1g3` (`report03.md`) | 新增 `ControlledProviderDriver` 注册表与多提供者调度契约，`dispatch-store` 纳入 `agy`；`TaskEditor` 与引擎共用 `tasks.dispatch.targets` 与细分原因码；Codex 普通只读新建支持 `>=0.170.0` + `app-server` 握手及自发现隔离目录（保留高权限路径 SHA-256 校验）；受控新建幂等放置唯一可见标签且不抢前台焦点 |
| [10](evidences/10-claude.md) Claude Code 受控驱动 | `t1g4` (`report03.md`) + Lead 装配 | 新增 `claude-dispatch.ts`、`claude-dispatch-helper.cjs`、`claude-dispatch.test.ts`（双向 `stream-json`、会话/父消息绑定、单次问答/读文件授权、防 init/echo/异会话伪受理），默认注册进 `index.ts` 并纳入桌面与 Linux 服务端打包 |
| [11](evidences/11-pi.md) Pi RPC 受控驱动 | `t1g5` (`report03.md`) + Lead 装配 | 新增 `pi-dispatch.ts`、`pi-dispatch-helper.cjs`、`pi-dispatch.test.ts`（`--mode rpc`、隔离目录、`huhu_ask_user` 扩展、区分排队与真实进入本轮、代际隔离、诚实标明 `workspaceRead` 不支持），默认注册并纳入打包 |
| [12](evidences/12-agy.md) AGY 受控驱动与 Q6 诚实阻塞 | `t1g2` (`report04.md`) + Lead 装配 | 新增 `agy-dispatch.ts`、`agy-dispatch-helper.cjs`、`agy-dispatch.test.ts`；核对 AGY 1.5.31 与官方文档确认控制请求会报错退出，依 Q6 对未验证生产安装诚实返回 `manual_launch_only`（「当前仅支持手动启动，尚无受控受理通道」），不伪造受理也不占用幽灵会话 |
| [13](evidences/13-machines.md) 机器管理行级直删 | `t1g2` (`report01.md`) | `HcMachinesDialog` 行级直接暴露「删除机器」（含连接失败行）、保护本机、确认默认聚焦取消、删除后回退本机 Space 并过滤任务候选；清理 2 处 `<details>` |
| [14](evidences/14-ssh.md) SSH 压缩顶栏与可调 SFTP 抽屉 | `t1g3` (`report01.md`) | 36px 控制栏 + 34px Shell 行、可拖宽 SFTP 抽屉（默认 350px，220–560px，窄屏抽屉）、清理 4 处 `<details>`、统一 Vault 时间 |
| [15](evidences/15-automation.md) 自动化中心计划抽屉与触发记录 | `t1g5` (`report02.md`) | 清理 4 处 `<details>`、移除面向用户的计划编号与修订噪音、模板改 `AnchoredPopover`、触发记录保留发生时数据、自动化中心同步支持新建每日/每周任务提醒 |
| [16](evidences/16-mail.md) 邮件披露收敛与失败保留 | `t1g4` (`report01.md`) | 清理 12 处 `<details>`、统一 `formatVaultInstant`、保留 IMAP `INBOX` 与发送失败输入 |
| [17](evidences/17-ledger.md) 记账披露收敛与业务日边界 | `t1g4` (`report01.md`) | 清理 10 处 `<details>`（筛选 `AnchoredPopover`、报表数据表 `Disclosure`）、保留账本业务日与第三方导入来源时区 |
| [18](evidences/18-permissions.md) 权限、主机与保险箱披露收敛 | `t1g5` (`report01.md`) | 清理 5 处 `<details>`、主机密钥按需核对窗口、SSH 授权按 Vault 时区显示次日 UTC 零点失效时分并跨界刷新 |
| [19](evidences/19-knowledge.md) 知识库与版本控制时间与去噪 | `t1g5` (`report01.md`) | 清理 4 处 `<details>`（完整保留 OK 编辑器正文 `Accordion.tsx:26` 与 `Callout.tsx:118`）、修复 `KnowledgeLifecycle` 与版本历史时区、去除作业/记忆/Wiki 技术折叠与内部编号 |
| 跨票收口 | `t1g1` (`report04.md`) + `t1g3` (`report04.md`) + Lead | 同步 62 份 E2E 规格选择器与命名用例（含 `p7-sessions.spec.ts`）、更新 8 份现行领域说明（288 处相对链接全过）、修复 4 处 CSS/UI 作者守护命中与 3 处 oxlint 报错 |

## 2. 独立差异审查结论（`t1g6/report01.md`）

独立 Codex（`gpt-6.3-astra` `medium`）审查提出 4 项 Blocking 与 3 项 Non-blocking，其中 6 项有实现调整，另 1 项仍有规格分歧。详见[独立审查原文](../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g6/report01.md)。
- **已修复 3 项 Blocking + 3 项 Non-blocking**：
  1. `controlled-provider.ts` 新增共享 `overlapsGlobalAgentConfig()` 统一阻断四家全局配置与环境变量目录双向重叠，接入全部四个驱动；
  2. `workspace-close.ts` 处理 `tasks.dispatch.stop.read` 返回 `NOT_FOUND` 时清除滞留意图，`HomecliModule.tsx` 仅同目标/整 Space 重定向，并补单测回归；
  3. `@huhu/ui/vault-time` 新增 `isLaterDstOverlap`，在 `TaskReminderPlans.tsx` 与 `TaskReminderEditor.tsx` 阻断周期提醒选择秋季夏令时重叠的较晚时刻并给出明确提示；
  4. `agy-dispatch.ts` 对无 `verifiedBridge` 生产安装返回 `manual_launch_only`；`NotificationList.tsx` 改用 `formatVaultInstant`；`dispatch.ts` 将 Pi `workspaceRead` 标为 `unsupported`。
- **保留审查异议（Blocking #1）**：普通只读受控新建在 Codex（`>=0.170.0` + `app-server` 握手）、Claude（双向 `stream-json` + 会话/父消息凭据）与 Pi（RPC + 回合事件与输入摘要）采用协议层实时核验，高权限路径（`workspace-write`、`nativeChoiceBridge`、原生恢复）继续保留严格构建 SHA-256 证明；AGY 保持 Q6 生产阻塞。审查员要求限定已验证发行组合。原 Lead 记录了不同取舍，未找到该差异获用户确认或完成独立复验的证据。

## 3. 已执行的验证证据

1. **Windows 定向单测（分阶段串行执行，按文件记录通过和跳过）**：
   - `packages/ui/test/slide-drawer.test.tsx` — 18/18 passed
   - `packages/ui/test/date-fields.test.tsx` — 22/22 passed
   - `packages/ui/test/theme.test.ts` — 53/53 passed
   - `packages/ui/test/shared-layout.test.tsx` — 11/11 passed
   - `packages/kernel/test/builtin-plugin-defaults.test.ts` — 1/1 passed
   - `packages/workbench/src/gateway/SshHostGrants.test.tsx` — 1/1 passed
   - `packages/workbench/test/system-motion.test.tsx` — 20/20 passed
   - `packages/workbench/test/command-palette-search.test.tsx` — 17/17 passed
   - `packages/workbench/test/dashboard-quick.test.tsx` — 4/4 passed
   - `packages/workbench/test/resources.test.ts` — 6/6 passed
   - `apps/engine/test/public-host.test.ts` — 1/1 passed
   - `plugins/tasks/test/task-board.test.ts` — 13/13 passed
   - `plugins/tasks/test/task-reminder-plans.test.tsx` — 17/17 passed（含审查修复后复验）
   - `plugins/tasks/test/tasks-module.test.tsx` — 90/90 passed
   - `plugins/tasks/test/dispatch-panel.test.tsx` — 10/10 passed
   - `plugins/tasks/test/agent-dispatch-executor.test.ts` — 4/4 passed
   - `plugins/automations/test/plan-presentation.test.ts` — 2/2 passed
   - `plugins/automations/test/plan-directory.test.ts` — 5/5 passed
   - `plugins/automations/test/motion-adoption.test.tsx` — 22/22 passed
   - `plugins/homecli/test/hc-machines.test.ts` — 11 passed, 1 skipped
   - `plugins/homecli/test/spaces-package.test.ts` — 7/7 passed
   - `plugins/homecli/test/workspace-canvas.test.tsx` — 18/18 passed
   - `plugins/homecli/test/workspace-lifecycle.test.ts` — 8/8 passed
   - `plugins/homecli/test/target-workspaces.test.ts` — 22/22 passed
   - `plugins/homecli/test/workbench-motion.test.tsx` — 71/71 passed（含 `NOT_FOUND` 回归复验）
   - `plugins/homecli/test/remote-task-dispatch.test.ts` — 1/1 passed
   - `plugins/homecli/test/launch-reconcile.test.ts` — 27/27 passed
   - `plugins/homecli/test/execution-receipts.test.ts` — 2/2 passed
   - `plugins/homecli/test/claude-dispatch.test.ts` — 13/13 passed（含隔离修复后复验）
   - `plugins/homecli/test/pi-dispatch.test.ts` — 17/17 passed（含隔离修复后复验）
   - `plugins/homecli/test/agy-dispatch.test.ts` — 14/14 passed（含 Q6 映射修复后复验）
   - `plugins/ssh/test/workspace-device-layout.test.ts` — 12/12 passed
   - `plugins/ssh/test/ssh-panels.test.tsx` — 9/9 passed
   - `plugins/ssh/test/connection-drawer.test.tsx` — 15/15 passed
   - `plugins/mail/test/account-dialog.test.tsx` — 23/23 passed
   - `plugins/ledger/test/motion-adoption.test.tsx` — 22/22 passed
   - `plugins/safe/test/personal-workspace.test.tsx` — 23/23 passed
   - `plugins/notes/test/service.test.ts` — 49 passed, 1 skipped
   - `plugins/notes/test/knowledge-detail-pane.test.tsx` — 22/22 passed
   - `plugins/versioning/test/conflicts.test.ts` — 11/11 passed
   - `plugins/homecli/test/waiting-inflight.test.ts` — 1 skipped（步骤 807，整份文件跳过）
2. **仓库守护脚本自测（`node --test`，全部通过）**：
   - `scripts/check-ok-class-collisions.test.mjs`、`scripts/check-homecli-terminal-boundary.test.mjs`、`scripts/ui-author-fixtures.test.mjs`（6/6）、`scripts/ui-author-vendor.test.mjs`、`scripts/ux-motion-wheel.test.mjs`（52/52）。
3. **锁文件与静态检查（按主会话实际范围修正）**：
   - `pnpm install --frozen-lockfile`（26 个工作区，0 处 inbox 残留）
   - `pnpm run lint`（`oxlint` + `check-lint-rules` + `stylelint` + `check-ui-colors` + `check-css-layers` + `check-css-classes` + `check-css-ownership` + `check-css-duplicates` + `check-ui-authors` + `check-homecli-terminal-boundary`，EXIT=0）
   - `pnpm run typecheck`（3 个 vendor + 25 个工作区包，`--workspace-concurrency=1`，步骤 902 退出码 0。审查修复后只复查了 UI、工作台、任务、自动化、Home CLI、引擎和桌面端 7 个包，步骤 1023 退出码 0）
   - `pnpm run build`（`@huhu/cli` + `@huhu/web` + `@huhu/desktop` `electron-vite build` + `check-ok-class-collisions.mjs --desktop` A=0/B=0/C=0，EXIT=0）
   - `node scripts/sync-version.mjs --check`（版本号统一为 `0.0.8`）与 `pnpm notices`

## 4. 未运行的验证（明确单列，不记为通过）

按用户明确指令（「注意不要进行全量测试和e2e」），以下项目本机未执行，后续远端运行单列于[第 5 节](#ci)：
1. **全量单元测试套件**：本机未运行 `pnpm test` / `vitest run`（由 `release.yml` Linux 作业执行）。
2. **Playwright E2E 与打包后 E2E**：本机未运行 `pnpm e2e`、`pnpm e2e:packaged` 或各票命名 E2E 用例（打包 E2E 子集与 Linux 服务端解包 E2E 由 `release.yml` 三平台作业执行）。
3. **三平台 12 格真实 Agent CLI 受控派发矩阵**：未在 Windows/macOS/Linux 真机上运行真实模型调用的 `task-dispatch.live.test.ts`（其中 AGY 1.5.31 按 Q6 生产仍阻塞为「只能手动启动」）。
4. **视觉像素、浅深色、1366×850 / 390×844、真实 OS 中文输入法与读屏实机验收**：待发版后在真机按需核对。

<a id="ci"></a>
## 5. 远端结果与未解决项

2026-12-16 回读同一提交的 [发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/49776432636)和两次普通 CI（[运行一](https://github.com/NAMEWTA/huhu/actions/runs/49776420520)、[运行二](https://github.com/NAMEWTA/huhu/actions/runs/49776431872)）。以下数字分别属于单次作业，未跨平台相加。

| 作业 | 实际结果 |
| --- | --- |
| [Linux 桌面发行](https://github.com/NAMEWTA/huhu/actions/runs/49776432636/job/153348140875) | `pnpm test` 有 11 个文件、68 条用例失败，45 条跳过。包括 Claude、Pi、AGY 受控驱动、任务字段、自动化时间、SSH、邮件和引擎。 |
| [macOS 打包](https://github.com/NAMEWTA/huhu/actions/runs/49776432636/job/153348140542)与 [Windows 打包](https://github.com/NAMEWTA/huhu/actions/runs/49776432636/job/153348140993) | 两端前四项通过，第五项在 [packaged.spec.ts](../../../../../../../tests/e2e/packaged/packaged.spec.ts) 第 362 行失败。状态均为 `blocked`，预期 `target_unsupported`，实际 `target_unavailable`。第六项未跑。 |
| Linux 服务端与发布 | 服务端作业成功。三个桌面作业失败，`release` 作业跳过。 |
| 普通 CI | [Ubuntu](https://github.com/NAMEWTA/huhu/actions/runs/49776420520/job/153348104370) 的 Knip 报三份助手脚本未使用。[Windows](https://github.com/NAMEWTA/huhu/actions/runs/49776420520/job/153348104351) 单测 24 条失败，[macOS](https://github.com/NAMEWTA/huhu/actions/runs/49776420520/job/153348104471) 单测 25 条失败。 |

[会话复盘](retrospective.md)记录复查路径。此次归档未修改产品、测试、工作流或标签，未重试发行。


## 6. 2026-12-17 修复与 `v0.0.8` 正式发布追记

保留第 5 节最初失败记录不变，以下为后续修复与最终发布结果：

- **两轮修复提交**：
  1. `f4b01a2c9fb70e3cad94ca10b9fce64344384bd8`（协同主题 [2026-12-16-v008-ci-fixes](../../../../../tools/herdr-core/2026-12-16-v008-ci-fixes/topic.md)，4 位并行 `Codex high` 实施 + 1 位独立 `Codex medium` 审查 `t1gc`）：补齐 `knip.json` 三份助手入口；拆分 `codex-dispatch.ts` 自定义参数原因码 `controlled_arguments_unsupported` 与临时 I/O 兜底 `controlled_configuration_unavailable`，修复 Windows/macOS 包内 E2E #5；同步自动化、任务、SSH、Engine、Mail 单测与 `boot()` 30s 超时。随后重打 `v0.0.8` 触发 [Run 49809897225](https://github.com/NAMEWTA/huhu/actions/runs/49809897225)，Windows/macOS 打包 E2E 与 Linux Server 全部转绿，仅 Linux `pnpm test` 因 Ubuntu `hostedtoolcache` Node 二进制带 `0777` 权限在三套驱动 `stamp()` 的 `0o002n` 校验处失败（49 条）。
  2. `92e21af3269ed9b9bf13b1d88f9451ba05815481`：对齐 `codex-dispatch.ts` 移除三套驱动与助手外置程序 `stamp()` 中的 `0o002n` 检查（保留真实路径、常规文件、元数据指纹、SHA-256 及私有目录 `0o077`/Unix socket `0o600` 校验），并执行 `oxfmt` 统一全仓 26 份文件格式。
- **正式发布结果**：重打附注标签 `v0.0.8`（对象 `85f758be65ff060a8bf04be291b65baed0a1755e` → `92e21af3269ed9b9bf13b1d88f9451ba05815481`），[发行工作流 49954464776](https://github.com/NAMEWTA/huhu/actions/runs/49954464776) 5/5 作业全绿。逐项核验 `SHA256SUMS.txt` 与全部 5 份安装包摘要一致后，于 `2026-12-17T02:31:03Z` 公开发布 [HUHU v0.0.8](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.8)（Latest）。完整发版证据见 [v0.0.8 发布记录](../../../../../ops/runs/2026-12-17-huhu-v0.0.8/summary.md)。
- **普通全量 CI 留存缺口（[Run 49954444218](https://github.com/NAMEWTA/huhu/actions/runs/49954444218)）**：Ubuntu `format:check`/`lint`/`knip`/`typecheck`/全量 `pnpm test` 已全通过，但开发态全量 `pnpm e2e` 仍有 102 失败 / 768 通过（此前静态改写的 62 份规格尚未实跑对齐）；macOS 单测有 1 条失败（`plugins/tasks/test/persistence-http.test.ts:998`，`inputRevision` 预期 1 实际 2）；Windows 单测有 1 条 5 秒默认超时（`plugins/homecli/test/workbench-tools.test.ts`）。上述三项均单列为后续专项待办。

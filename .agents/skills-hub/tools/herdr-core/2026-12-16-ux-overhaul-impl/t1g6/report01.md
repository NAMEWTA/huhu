# task01 独立差异审查回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g6（Windows 全局 Core，codex-reviewer，gpt-6.3-astra medium）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g6\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g6\report01.md
- 业务验收报告 — 无，本次仅交回审查意见
- 执行结果 — done。审查完成，建议暂缓 v0.0.8 放行。4 项 Blocking，3 项 Non-blocking，另列验证缺口。

## 成果与运行指针

工作目录 D:\Document\code\huhu。已核对 topic.md、manifest.tsv、HC_TERMINAL_ID 与 hc get t1g6。基线 HEAD 93ad02760，含暂存、未暂存及未跟踪文件。交回前 git diff HEAD --shortstat 为 495 个已跟踪文件，10995 行新增、16761 行删除。审查中统计有变化，行号取阅读时工作树。按全仓路径和符号扫描、重点文件逐段阅读及跨模块调用链核对，未逐行人工核验所有差异。以下路径均相对项目根，规格位于 .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/。

## 规格轴 · 已证实 Blocking

1. **受控准入未约束到已验证发行组合**（spec.md:104、125）。plugins/homecli/src/engine/claude-dispatch.ts:221–259 接受任意三段数字版本和所需帮助选项，pi-dispatch.ts:139–159、242–266 检查入口或帮助后同样返回 nativeChoiceBridge=true。两者用本次发现的文件计算摘要，能发现后续替换，无法证明首次发现的版本经过验证。codex-dispatch.ts:180–182、325–338、355–361 对普通新建仅设版本下限，特权桥摘要还在 codex-dispatch-helper.cjs:124–127 重复维护。dispatch.ts:98–104 会把准备成功的目标列为可派。建议由宿主提供按平台、架构、版本及程序和桥摘要限定的已验证组合，未知组合只开放手动启动，helper 独立核对同一份准入信息。补未知版本、未登记摘要及替换后重新探测用例。此处确认准入规则缺口，未推断实际发生伪受理。

2. **自定义运行目录可与另一提供者的全局配置重叠**（任务第 3 面、spec.md:104）。plugins/homecli/src/engine/claude-dispatch.ts:70–81、100–122、216–221 允许外部指定 config，仅排除 Claude 自身全局目录及运行子目录，并在探测前创建目录。agy-dispatch.ts:94、112–123、187–190、212–220 同样没有统一排除其他全局配置。codex-dispatch.ts:197–203、249–264 仅针对 Codex 检查。误配置时其他提供者的全局目录可成为受控进程的配置目录，隔离约束失效。建议四家复用同一真实路径检查，在创建目录和探测前限定各自私有根，拒绝与任一家全局配置目录及环境覆盖目录双向重叠。仅静态确认可接受错误目录，未触碰任何用户配置，也未观察到实际写入。

3. **停止意图未送达后，整个 Space 的关闭操作可持续卡在核对旧请求**（spec.md:157）。plugins/homecli/src/ui/workspace-close.ts:76–89 在发出 stop 前持久化。若断线发生在服务收到请求之前，仍运行的同代任务会继续产生 stop，核对时 tasks.dispatch.stop.read 因无记录抛 NOT_FOUND（plugins/tasks/src/engine/dispatch.ts:519–524），无法走到清理。plugins/homecli/src/ui/HomecliModule.tsx:1033–1036 又把任意标签的下一次关闭重定向到该旧意图。只要原运行仍活且无记录就会循环，其他标签也无法正常关闭。建议按目标隔离待核对状态，核实同代仍活、权限有效且明确未受理后允许用户主动重试，未知时继续只读核对。补首次 stop 未送达、重进、关闭另一标签场景。plugins/homecli/test/workbench-motion.test.tsx:1706–1714 的 read 始终成功，未覆盖此分支。

4. **周期提醒丢失秋季重叠时间的“较晚”选择**（spec.md:36、83–84）。packages/ui/src/components/DateFields.tsx:336–340、395–397 允许选两次出现中的任一次。plugins/tasks/src/ui/TaskReminderPlans.tsx:46–49、214–218 与 plugins/automations/src/ui/plan-presentation.ts:28–42 均只保存日期、时分和星期。plugins/automations/src/engine/clock.ts:79–84 固定取较早匹配，已过则跳过。当用户在两次出现之间选择当天较晚一次，未来时间校验通过，首次提醒却会跳到次日或下周。建议在两个入口共用转换和下一次预览，若只支持较早一次，明确禁用无法兑现的较晚选择并解释，或将选择传到调度器并保持单次去重。补每日、每周在两次出现之前及之间的用例。

## 规格轴 · 已证实 Non-blocking

1. **AGY 未验证时提示不完整**。plugins/homecli/src/engine/agy-dispatch.ts:228–245 对能输出流但没有 verifiedBridge 的生产安装返回 provider_acceptance_unavailable。dispatch.ts:100–104 只传播原因码，plugins/homecli/src/shared/catalog.ts:205、237 和 plugins/tasks/src/ui/TaskEditor.tsx:855 最终显示“当前 CLI 缺少可核验的受理通道”，没有说明仍可手动启动。Q6 自动派发已阻断。建议对此情形映射到已有 manual_launch_only，并保留诊断原因。

2. **通知列表跨年不显示年份**。packages/workbench/src/notifications/NotificationList.tsx:61–62、93 自建格式器固定月日时分，缺区时整段时间消失。与 design.md:61 的跨年及不可用文案不符。建议直接使用 packages/ui/src/vault-time.ts 的 formatVaultInstant。此处为基线已有、统一时间改造遗漏，未发现其使用设备时区。

3. **Pi 的工作区读取能力描述与启动参数不一致**。plugins/homecli/src/engine/dispatch.ts:149–167 将无阻塞原因的原生提供者统一标成运行时核验 workspaceRead。pi-dispatch-helper.cjs:43–46、191–201 禁用内置工具、上下文文件和 MCP，仅允许提问工具。该组合没有工作区读取工具。建议按驱动返回 unsupported 及原因，直到有已核验的读取能力。

## 规范轴与排除结果

- 目录隔离及准入违反见 Blocking 1、2，不重复计数。未发现新增旧格式读取器、迁移或兼容别名。rg 检索现行源码、测试与文档，plugins/inbox、CaptureFrontmatter、inboxPending、旧关闭组件及 DisclosureSummary 无产品入口。inbox.capture 仅见 apps/engine/test/engine.test.ts:345 的拒绝断言。startAt 的生产命中为 packages/contracts/src/kinds/task.ts:104、plugins/tasks/src/engine/task-sync-validation.ts:17、plugins/versioning/src/engine/index.ts:52，均明确拒绝旧字段。历史规格含旧定位。用 git show HEAD:packages/contracts/src/kinds/capture.ts 对照新 comment.ts，评论 schema 字段及默认值保留，TaskReceiptInbox、邮件 INBOX、SessionBrowser 仍在。
- apps、packages、plugins 的产品 JSX 排除 test 和上游 Accordion、Callout 后未见原生 details/summary。编辑器上游 Markdown 解析、序列化与注释有文本命中。未见自有产品时间展示直接用无区 toLocaleString 或 GMT+8。设置候选、纯日历计算、账本来源时间和 SSH 授权 UTC 契约分开处理。上游 ThreadCard.tsx:50–54、240、TimelinePanel.tsx:132–137、ActivityPanelBurstRow.tsx:43 有设备本地格式化，未确认 Huhu 实际挂载这些上游视图，未列为已证实泄漏。
- plugins/homecli/src/engine/index.ts:133–140、236–238 默认四个驱动 ID 不同，同提供者先剔除默认再注入，dispatchProviders 最后覆盖。controlled-provider.ts:42–48 拒绝重复。launch-reconcile.test.ts:129–131 测注册器，dispatch.live.test.ts:111 等有 dispatchProviders 注入，未找到直接覆盖 opts.controlledProviders 与默认四家共存的集成用例。
- 四个 helper 均有签名校验。Claude 需关联 assistant 消息，Pi 需 started 和回合事件，未见仅凭终端文本回显记受理。dispatch.ts:295、405–423 与 dispatch-store.ts:247–255 写前保存 sending，后续转观察。spaces.ts:393–396、421–456 和 sessions.ts:470–473 对临时登记、目录身份、只读及回收分开控制。未发现把临时预览直接写入常用 Space 的路径。
- TaskEditor.tsx:384–424、489–516、585–617、1004–1024 有组合输入延后、单飞、三方合并和离开屏障。TaskDispatchPanel.tsx:171、205 调用 flushTaskDetail。TaskReminderPlans.tsx:51–80 按游标读取并去重，TaskDetail.tsx:159 传递只读状态。未实测 IME 时序、晚到回执与并发修改。
- workbench-agents.ts:499–536 接管限制桌面、可写、同代外部根进程，workspace-layout.ts:420–460 在终止前核实绑定并读取结果。HcMachinesDialog.tsx:172–195 和 HomecliModule.tsx:2161–2162 有删除后回退。plugins/ssh/src/ui/ConnectionWorkspace.tsx:568–591、629–646 保留终端和面板并提示断开影响。未实测跨窗口单次结算、切换分栏后的焦点、目录及传输状态。

## 发版与未证实风险

- 根、apps/desktop、apps/server 的 package.json:3 仍为 0.0.7。按 topic 由 Lead 最终升版。git ls-files -o --exclude-standard 除协调记录外有 19 个文件，包括新驱动、helper、共享组件、测试与 meeting-notes 示例，未见明显临时产物。发版前须确认新文件入提交，特别是四家中新增的三组驱动和 helper。桌面 engine-supervisor.ts:193–196、electron-builder.yml:23–30 与服务端 scripts/package.mjs:49–52、bin/huhu:8–11 的四组路径对应。
- git diff HEAD --check 未输出问题。对变更及未跟踪的 src 文件做静态 import 路径与依赖比对，未发现明显缺失的相对模块。packages/workbench/src/AutomationPlanFields.tsx:5 使用 zod，packages/workbench/package.json:15–27 未直接声明，基线已有，建议补直接依赖并核对锁文件。当前 Windows 文件系统检查不能证明 Linux 大小写解析通过。未证明有新增无用导出、命令注入或 CI 必败项。
- **未运行** Vitest、Playwright、构建、类型检查、lint、打包、真实 CLI、SSH 或桌面交互。无三系统十二格真实受理证据，AGY 未验证安装仍须按 Q6 记阻塞。未运行任何业务代码或测试。仅使用静态文件读取、rg、Git 差异与清单、Core 身份查询和本地 Modern Web Guidance 的 search/retrieve。未改业务、测试、配置或清单。

## 阻碍与接续

只读审查已交回。建议 Lead 在修复上述 4 个阻塞项后按原路径复核，再决定发版。唯一写入为本回执。

## Lead 验收

- 验收结论：accepted & findings addressed（2026-12-16）
- 逐项处置记录：
  - **Blocking #2（跨提供者全局配置重叠）**：已修复。在 `controlled-provider.ts` 新增共享 `overlapsGlobalAgentConfig()`，统一拦截全部四家全局配置与环境变量目录双向重叠，并在 `codex`/`claude`/`pi`/`agy` 四家驱动创建目录前统一调用。
  - **Blocking #3（停止意图未送达卡死整 Space 关闭）**：已修复。`workspace-close.ts` 核对 `tasks.dispatch.stop.read` 遇到 `NOT_FOUND` 时清除滞留关闭意图并提示重试；`HomecliModule.tsx` 仅对同目标或整 Space 重定向待核对意图，不阻断其他标签正常关闭；已在 `workbench-motion.test.tsx` 增补回归单测。
  - **Blocking #4（周期提醒秋季夏令时重叠“较晚一次”静默跳天）**：已修复。在 `@huhu/ui/vault-time` 新增 `isLaterDstOverlap`，并在 `TaskReminderPlans.tsx` 与 `TaskReminderEditor.tsx` 对 `daily`/`weekly` 重叠较晚时刻阻断保存并明确说明改选一次性或其他时刻。
  - **Non-blocking #1 / #2 / #3**：全部修复。`agy-dispatch.ts` 未验证生产安装映射为 `manual_launch_only`（显示「只能手动启动」）；`NotificationList.tsx` 改用 `formatVaultInstant` 跨年显年；`dispatch.ts` 将 Pi 的 `workspaceRead` 诚实标为 `unsupported`。
  - **Blocking #1（普通只读新建的协议核验 vs 发行构建固定哈希）**：按 S08 实机修复目标与 Q6 决定明确保留当前边界——高权限路径（`workspace-write`、`nativeChoiceBridge` 原生桥与原生恢复）继续受已核验构建 SHA-256 严格约束；普通只读受控新建在 Codex（`>=0.170.0` + `app-server` 握手）、Claude（双向 `stream-json` + 会话/父消息受理凭据）与 Pi（RPC + 回合事件与输入摘要核验）上走协议层实时核验，避免用户升级 CLI（如本机 `codex 0.178.0`、`pi 1.10.0`）后再次全线阻断；AGY 因官方 Headless 文档不支持控制请求继续按 Q6 诚实阻塞为「只能手动启动」。三系统十二格真实运行矩阵未在本机执行，如实登记为 `evidence.md` 未验证项。
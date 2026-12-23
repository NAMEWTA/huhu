# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report01.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\03-shared-ui-primitives-and-css-baseline.md`（Lead 独占维护）
- 执行结果 — done（实施回执，待 Lead 验收）

## 成果与运行指针

- Windows，工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a03-shared-ui-primitives`。已核对 `HC_TERMINAL_ID=t1gn`、清单 `active`、基线 `05cd30b9ebdb4fd11aa644b546be158f81107c6f` 与起始工作区干净。
- 提交 `9c14719d1981e93cc4c66a0ae7210668e8157e3a`。提交前已核对暂存清单，提交后 `git status --short` 为空，102 个文件变更，新增 900 行、删除 189 行。原始命令输出在本终端，没有另存业务验收原件。
- 依据 A03、D-04、M11 与本次派发，Git 历史读取器迁至 `@huhu/contracts/git-history`。前后 Git blob 均为 `4220e59bd206c25d116c4a90609bd050789e0b95`。UI 4 处组件、2 处测试、Versioning 4 处、HomeCLI 3 处共 13 处一次切换。实现、Git 输入、读取范围、输出与权限检查不变。无新增依赖、锁文件改动或旧入口转发。
- 已通过本机缓存的 Modern Web Guidance 执行 search 与 retrieve，核对了原生表单、自动填充、输入法、模态框、键盘、复制与可访问性。
- Lead 在执行期间追加授权时间格式化迁出与相关调用、定向测试。已将 `vault-time.ts` 从 UI 移至 `@huhu/contracts/vault-time`，Git blob 前后均为 `0e9bf98fb042c09d52aceabd27cf135841b642fe`。61 个源码调用文件已直接切换，包含 Automations 的 shared 与 UI、工作台和其他插件。UI 根导出的时间符号、旧子路径及 Automations 的 formatMoment 包装函数已删除。原纯格式化断言迁到 contracts 并补测 30/60 分钟夏令时回拨。自动化测试直接验证一次性计划的摘要投影。
- 以现有脚本读取 CSS 后运行一次 `--write`，按原 JSON 键序与缩进只保留仍重复的选择器。复用检查脚本的 PostCSS 计数与基线提交逐键比较，88 条中 31 条只有一次、30 条未命中，27 条活重复的选择器和次数均未变，留给 A16。新增 CSS 由 components 层导入。Sonner 白名单、四套主题、OK 作用域、桌面与 Web 首条七层声明均保持原样。

### 共享入口和使用要点

新原语及类型由 `packages/ui/src/index.ts` 显式导出。后续票据从 `@huhu/ui` 引用。业务页仅按授权切换导入，留待后续票据接入新原语。

| 原语 | 接入与保留行为 |
| --- | --- |
| PasswordInput | 原生 input 接收 ref、name、form、校验、autoComplete 和事件。默认 new-password，可用 generate 关闭或开启生成。current-password 默认不生成。默认取 24 个独立的 64 字符表取值，用 crypto.getRandomValues。受控和非受控输入都由原生 input 事件回传。 |
| ConfirmDialog | open、title、children、onConfirm、onCancel，支持 confirmLabel、cancelLabel、danger、loading、returnFocusRef。沿用 Dialog，初焦取消，原生 cancel 处理 Esc。遮罩按下与抬起必须配对，旧浏览器回退检查指针和边界。 |
| ConflictResolver | fields 传入 label、local、latest 的展示文本，仅比较差异。onCopy 由调用方复制完整草稿并回报结果，onCancel 取消离开，onResubmit 由调用方持最新版本重提。组件不发起写请求。 |
| KeyValueGrid | items 传入 label、value，可逐行设置 truncate、copyable、action。可传宿主 writeText。复制走已有 CopyFeedbackButton，保留完整内容与失败反馈。 |
| ShortcutKbd | keys 传快捷键登记串，platform 可用 darwin、win32、linux 等覆盖。逐键渲染 kbd，同时提供可读名称。 |

#### 调用映射

按 Git 跟踪的 apps、packages、plugins 下各工作区 src 内 TS 和 TSX 文件统计，排除 vendor 路径，精确匹配模块字符串。下表为迁移前基线，交集为两入口均出现的文件数。迁移后只使用时间格式化的 `MailPresentation.tsx`、`ReconnectSchedule.tsx` 不再导入根入口，实际为 277、83、76。

| 工作区 | @huhu/ui | @huhu/ui/controls | 交集 |
| --- | ---: | ---: | ---: |
| apps/desktop | 1 | 0 | 0 |
| apps/web | 2 | 0 | 0 |
| packages/editor | 1 | 0 | 0 |
| packages/workbench-app | 1 | 0 | 0 |
| packages/workbench | 47 | 17 | 17 |
| plugins/automations | 12 | 3 | 3 |
| plugins/homecli | 32 | 5 | 4 |
| plugins/ledger | 21 | 11 | 11 |
| plugins/mail | 18 | 13 | 11 |
| plugins/mcp | 5 | 0 | 0 |
| plugins/notes | 38 | 8 | 7 |
| plugins/safe | 5 | 2 | 2 |
| plugins/ssh | 63 | 7 | 6 |
| plugins/tasks | 26 | 14 | 13 |
| plugins/versioning | 7 | 3 | 2 |
| 合计 | 279 | 83 | 76 |

`src/controls.ts` 目前为作者侧的受限控件入口。根入口经它转出 Button、Disclosure 及对应类型、EntryForm、EntryInput。CardActionButton、CompletionButton、ContentButton、RoundSubmitButton、NewTabIconLink、InitialAvatar、useInitialTransition、useControlErrorMotion、useValueChangeMotion 仍由 controls 提供。A03 没有将新组件重复挂到子路径。后续收敛需同步处理这 83 个文件和控件作者规则。

### 改动清单

```text
M	oxlint.json
M	packages/contracts/package.json
R100	packages/ui/src/git-history/read.ts	packages/contracts/src/git-history/read.ts
R100	packages/ui/src/vault-time.ts	packages/contracts/src/vault-time.ts
A	packages/contracts/test/vault-time.test.ts
M	packages/ui/package.json
M	packages/ui/src/components/CommitGraph.tsx
M	packages/ui/src/components/CommitGraphTable.tsx
A	packages/ui/src/components/ConfirmDialog.tsx
A	packages/ui/src/components/ConflictResolver.tsx
M	packages/ui/src/components/DateFields.tsx
M	packages/ui/src/components/Dialog.tsx
M	packages/ui/src/components/GitFileComparison.tsx
A	packages/ui/src/components/KeyValueGrid.tsx
A	packages/ui/src/components/PasswordInput.tsx
M	packages/ui/src/components/ScheduleSummary.tsx
A	packages/ui/src/components/ShortcutKbd.tsx
M	packages/ui/src/components/commit-graph-model.ts
M	packages/ui/src/components/host-ui.ts
M	packages/ui/src/components/ui.tsx
M	packages/ui/src/index.ts
A	packages/ui/src/styles/components/shared-fields.css
M	packages/ui/src/styles/index.css
M	packages/ui/test/commit-graph-selection.test.tsx
M	packages/ui/test/commit-graph.test.ts
A	packages/ui/test/confirm-dialog.test.tsx
A	packages/ui/test/conflict-resolver.test.tsx
M	packages/ui/test/date-fields.test.tsx
M	packages/ui/test/dialog-motion.test.tsx
A	packages/ui/test/key-value-grid.test.tsx
A	packages/ui/test/password-input.test.tsx
A	packages/ui/test/render-ui.ts
A	packages/ui/test/shortcut-kbd.test.tsx
M	packages/workbench/src/AutomationPlanFields.tsx
M	packages/workbench/src/PlanPreviewSave.tsx
M	packages/workbench/src/gateway/GatewayModule.tsx
M	packages/workbench/src/gateway/SshHostGrants.test.tsx
M	packages/workbench/src/gateway/SshHostGrants.tsx
M	packages/workbench/src/health/HealthModule.tsx
M	packages/workbench/src/home/HomeModule.tsx
M	packages/workbench/src/notifications/NotificationList.tsx
M	packages/workbench/src/settings/AboutPage.tsx
M	packages/workbench/src/settings/HostAccessPage.tsx
M	packages/workbench/src/settings/StoragePage.tsx
M	packages/workbench/src/settings/WorkbenchTimeZone.tsx
M	plugins/automations/src/shared/schedule-summary.ts
M	plugins/automations/src/ui/AutomationHomeWidget.tsx
M	plugins/automations/src/ui/KnowledgeReceipt.tsx
M	plugins/automations/src/ui/OccurrenceDetail.tsx
M	plugins/automations/src/ui/OccurrenceHistory.tsx
M	plugins/automations/src/ui/PlanDirectory.tsx
M	plugins/automations/src/ui/RunsPanel.tsx
M	plugins/automations/src/ui/TaskReminderEditor.tsx
M	plugins/automations/src/ui/plan-presentation.ts
M	plugins/automations/test/plan-presentation.test.ts
M	plugins/homecli/src/engine/target-workspace-capabilities.ts
M	plugins/homecli/src/engine/target-workspaces.ts
M	plugins/homecli/src/engine/workbench-changes.ts
M	plugins/homecli/src/ui/HomecliSettingsPage.tsx
M	plugins/homecli/src/ui/WorkbenchSpaces.tsx
M	plugins/homecli/src/ui/history/HistoryDetail.tsx
M	plugins/homecli/src/ui/history/HistoryPanel.tsx
M	plugins/ledger/src/ui/OverviewActivity.tsx
M	plugins/mail/src/ui/MailDraftPlans.tsx
M	plugins/mail/src/ui/MailModule.tsx
M	plugins/mail/src/ui/MailPresentation.tsx
M	plugins/mcp/src/ui/McpSourcesPanel.tsx
M	plugins/notes/src/ui/HomeWidget.tsx
M	plugins/notes/src/ui/KnowledgeAgent.tsx
M	plugins/notes/src/ui/KnowledgeJobs.tsx
M	plugins/notes/src/ui/KnowledgeLifecycle.tsx
M	plugins/notes/src/ui/KnowledgeMemory.tsx
M	plugins/notes/src/ui/KnowledgeSearch.tsx
M	plugins/notes/src/ui/KnowledgeWiki.tsx
M	plugins/notes/src/ui/NoteDocument.tsx
M	plugins/notes/src/ui/archives/ArchivesViews.tsx
M	plugins/notes/src/ui/viewers/FileViewer.tsx
M	plugins/notes/src/ui/viewers/ImageAndUnknown.tsx
M	plugins/notes/src/ui/viewers/TextFileView.tsx
M	plugins/safe/src/ui/SafeModule.tsx
M	plugins/ssh/src/ui/AuthenticationDialog.tsx
M	plugins/ssh/src/ui/Authorizations.tsx
M	plugins/ssh/src/ui/ConnectionWorkspace.tsx
M	plugins/ssh/src/ui/FilePropertiesDialog.tsx
M	plugins/ssh/src/ui/FileTable.tsx
M	plugins/ssh/src/ui/HostOverview.tsx
M	plugins/ssh/src/ui/MonitorSidebar.tsx
M	plugins/ssh/src/ui/ReconnectSchedule.tsx
M	plugins/ssh/src/ui/SshModule.tsx
M	plugins/ssh/src/ui/SshSharedTools.tsx
M	plugins/ssh/src/ui/TerminalRecordings.tsx
M	plugins/tasks/src/ui/TaskDetail.tsx
M	plugins/tasks/src/ui/TaskDispatchPanel.tsx
M	plugins/tasks/src/ui/TaskFollowUp.tsx
M	plugins/tasks/src/ui/TaskReminderPlans.tsx
M	plugins/versioning/src/engine/descriptors.ts
M	plugins/versioning/src/engine/repo.ts
M	plugins/versioning/src/engine/sync.ts
M	plugins/versioning/src/ui/VersioningModule.tsx
M	plugins/versioning/src/ui/sync/SyncPage.tsx
M	scripts/check-lint-rules.mjs
M	scripts/css-duplicates-baseline.json
```

### 验证

验证在上述工作树进行。PATH 前置 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin`，TEMP 和 TMP 均指向 `D:\Document\code\huhu\temp\win-tmp`，依赖仓库在 `D:\.pnpm-store\v11`。Windows 下可用内存、C/D 卷的余量及使用率通过启动门槛核对，NTFS 不提供 inode 用量。每个测试文件分别取得验证槽并串行运行。下表按模块列出最终结果，复跑不重复计数。以下为复跑命令模板。

```powershell
$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run <单个文件>
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-duplicates.mjs
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-classes.mjs
node "$slot\with-verify-slot.mjs" -- node scripts/check-lint-rules.mjs
```

共 28 个文件，最终 404 项通过，1 项按平台跳过，0 项失败。5 个新原语的 16 项独立测试全部通过。另有 1 项回归测试确认普通 Dialog 即使采用 confirmation 布局也保留原有遮罩按下行为。

| 单测文件 | 通过 | 跳过 |
| --- | ---: | ---: |
| `packages/ui/test/password-input.test.tsx` | 4 | 0 |
| `packages/ui/test/confirm-dialog.test.tsx` | 3 | 0 |
| `packages/ui/test/conflict-resolver.test.tsx` | 2 | 0 |
| `packages/ui/test/key-value-grid.test.tsx` | 2 | 0 |
| `packages/ui/test/shortcut-kbd.test.tsx` | 5 | 0 |
| `packages/ui/test/dialog-motion.test.tsx` | 23 | 0 |
| `packages/ui/test/commit-graph-selection.test.tsx` | 6 | 0 |
| `packages/ui/test/commit-graph-resize.test.tsx` | 1 | 0 |
| `packages/ui/test/commit-graph.test.ts` | 4 | 0 |
| `plugins/versioning/test/repo.test.ts` | 6 | 0 |
| `plugins/versioning/test/sync.test.ts` | 22 | 1 |
| `plugins/versioning/test/domain-exposure.engine.test.ts` | 5 | 0 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 22 | 0 |
| `plugins/homecli/test/target-workspaces.test.ts` | 22 | 0 |
| `plugins/homecli/test/workbench-tools.test.ts` | 4 | 0 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 72 | 0 |
| `packages/contracts/test/vault-time.test.ts` | 3 | 0 |
| `plugins/automations/test/plan-presentation.test.ts` | 2 | 0 |
| `packages/ui/test/date-fields.test.tsx` | 22 | 0 |
| `plugins/automations/test/cron-presets.test.ts` | 15 | 0 |
| `plugins/automations/test/plan-directory.test.ts` | 5 | 0 |
| `plugins/automations/test/motion-adoption.test.tsx` | 22 | 0 |
| `packages/ui/test/control-feedback.test.tsx` | 13 | 0 |
| `packages/workbench/src/gateway/SshHostGrants.test.tsx` | 1 | 0 |
| `packages/workbench/test/system-delete-dialog.test.tsx` | 12 | 0 |
| `plugins/ssh/test/host-sidebar.test.tsx` | 6 | 0 |
| `plugins/ssh/test/ssh-panels.test.tsx` | 9 | 0 |
| `plugins/tasks/test/tasks-module.test.tsx` | 91 | 0 |
| 合计 | 404 | 1 |

`plugins/versioning/test/sync.test.ts` 中的通配符文件名 `x*` 用例由原有 `test.skipIf` 在 Windows 跳过。

- `check-css-duplicates.mjs` 通过，登记与实测均为 27。 `check-css-classes.mjs` 通过，1,738 个类、55 个既有例外。 `check-lint-rules.mjs` 通过，新增 4 个违规样例和 2 个允许样例，覆盖 engine、shared、根入口、单层及嵌套子路径、contracts 允许路径。
- `git grep` 排除 .agents 历史资料后，旧 Git 与时间子路径、旧相对路径均无匹配。插件 engine 与 shared 源码对 UI 包的引用为零。用 TypeScript 解析 61 个时间调用文件的导入并和基线比对，替换源以外的导入绑定一致。`git diff --cached --check` 及提交后 `git diff --check 05cd30b9ebdb4fd11aa644b546be158f81107c6f HEAD` 均通过。
- 首轮 `target-workspaces.test.ts` 两个失败分别涉及普通目录被当作 Git 检出、本地发现的归属不符。临时目录位于主检出内，`git -C $env:TEMP rev-parse --show-toplevel` 返回 Huhu 主仓库。仅对验证进程设置 `$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'` 后 22/22 通过，未修改全局 Git 配置。
- `workbench-tools.test.ts` 首轮 2/4，两项真实 Git 与引擎测试超过默认 5 秒。使用上述 Git 上界并追加 `--testTimeout=60000` 后 4/4 通过，原断言不变。
- 首次将遮罩手势应用于普通 Dialog 时，HomeCLI 的新增空间、机器与环境草稿相关用例有 3 项失败，首轮 69/72。按 Lead 确认，仅 ConfirmDialog 显式指定 `dismissOnBackdrop="click"`。普通 Dialog 启用遮罩关闭后保持按下即关，布局不影响行为。新增普通 Dialog 使用 confirmation 布局的回归断言。复验 HomeCLI 72/72、确认框 3/3、普通对话框 23/23、SSH 15/15、Tasks 91/91、工作台删除对话框 12/12 全部通过。
- 初轮的复制反馈、日期字段与主机授权用例有 React act 提示，改用异步 act 等待状态更新。这三处复验通过。Tasks 两个用例仍有 React act 提示，涉及列表焦点与日期控件。HomeCLI 有 jsdom 不识别 `<search>` 的提示。另有 Vitest 工作区配置弃用、验证脚本 Node DEP0190 和 Git 换行符提示。

未运行全仓检查、构建、打包、E2E、视觉截图或安装包验收。jsdom 通过 cancel 事件模拟未被消费的 Esc，遮罩测试覆盖后备指针路径。原生浏览器自动填充、真实输入法、原生遮罩和跨宿主渲染待 Lead 验收。没有本任务仍在运行的验证进程。

## 阻碍与接续

实施无阻碍。后续整合、跨宿主验收及工作树回收由 Lead 统一安排。

- Lead 可串行运行 `tests/e2e/agents/hc10-change-graph.spec.ts` 的“hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径”和“hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用”，以及 `tests/e2e/shell.spec.ts` 的“设置：时区改变后页面显示该时区的当前日期，非法时区被拒绝且不写入”和 `tests/e2e/workflows/automation-forms.spec.ts` 的“U07 四种动作在 1280×800、125% 下可一屏创建，排期摘要与保存计划一致”。共享样式交付需由 Lead 跑 `pnpm build`。
- 超时的工作区工具测试留下 3 个临时夹具，已核对创建时刻、Fixture 提交、分支和测试文件。自动审批以 `blocked by policy` 拒绝递归清理，保留在 `D:\Document\code\huhu\temp\win-tmp\` 下，未计入提交。分别为 `huhu-workbench-changes-5jVwcD`（290,205 字节）、`huhu-pane-scope-e4ASaL`（291,076 字节）、`huhu-pane-scope-e4ASaL-review`（130 字节）。它们是用例创建的独立小仓库及其检出，与 Huhu 项目工作树无关。

## Lead 验收

- 清单决定：已核对提交 `9c14719d1` 与独立审查报告 [t1gm/report01.md](../t1gm/report01.md)（`REQUEST_CHANGES`：S1 Major + N1 Minor）。现派发 `task02.md` 修复 S1 与 N1 后复审，暂不合入整合分支。

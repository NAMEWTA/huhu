# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dp（Windows 本机默认 Core，外部 Lead 收取）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dp\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dp\report01.md
- 业务验收报告 — [P09 联合验收](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/09-integrated-acceptance.md)，由 Lead 更新，本次未编辑。
- 执行结果 — done（代码和用例已提交，待 Lead 验收）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。基准 f03707e9ce88bb11a8ef441281565c8faba48f90，提交 5d97039e4285784cddc31c0a27a8e4cd112f06f9。已核 HC_TERMINAL_ID、hc get t1dp、topic.md 及 manifest.tsv 的 active 指针。使用 git -c core.symlinks=false 按以下文件提交，提交后工作树干净。无附件，观察随本回执交回。

- packages/editor/harness/main.tsx
- packages/editor/src/rich/RichMarkdownEditor.tsx
- packages/editor/src/rich/at-reference.ts
- packages/editor/src/rich/compact.tsx
- packages/editor/src/rich/rich.d.ts
- packages/editor/test/compact-agent-highlight.test.tsx
- packages/editor/test/e2e/sp6.spec.ts
- plugins/tasks/src/ui/TaskReferences.tsx
- plugins/tasks/test/task-references.test.tsx

### 处理结果

- 依据 [t1dn 回执](../t1dn/report01.md) 和主树性能规格 F1、F3、F4 追查。基准代码中的 Tiptap Suggestion 只在匹配状态改变时更新，已展开菜单保存上次 items，旧行和回车都可直接调用旧命令。静态确认存在陈旧候选路径，未实测越权读取。
- 任务作用域收到 knowledge.policyChanged 时同步撤下已发布的搜索结果，覆盖查询通知和 React 提交之前的选择窗口。沿用原来的精确重置与重同步逻辑。紧凑输入将 pages 的变化传到 RichMarkdownEditor，在布局阶段对原插件刷新当前查询。空菜单清空并隐藏，首次就绪或新结果到达会重新显示。鼠标拒绝已移除的行，鼠标、回车、Tab 在执行前用当前搜索结果复核路径和类型。无候选时保留编辑器原有按键行为。
- 复用现有 CompactMarkdownInput、Tiptap、浮层与测试页。按主树 Modern Web Guidance 离线 search 与 retrieve，保留焦点及输入法保护，无新增浏览器能力或依赖。未更改 vendor、授权过滤、草稿写入或端口生命周期。
- 关闭锁保持不变。apps/engine/src/boot.ts 的 shutdown 在 beginClose 后发布 engine.closing 并关闭服务与库。packages/workbench/src/engine-client/client.ts 的普通断线走 reconnecting，react.tsx 中 connected 可重置刷新控制器，不能证明已经关闭的引擎恢复。桌面 apps/desktop/src/renderer/main.tsx 在离开 ready 时清除端点，Web apps/web/src/main.tsx 在会话、代次或库实例变化时冻结旧会话。补充同连接 hello 不复读、新连接恢复的断言，未放宽旧连接限制。

## 阻碍与接续

交回无阻碍。真实紧凑编辑器单测覆盖首次候选就绪、撤权、旧行、回车、焦点、选区、草稿、实例和端口。任务单测使用真实查询及事件链路，检查撤权事件内搜索已清空、补读和关闭锁。Electron Playwright 用受控候选驱动真实紧凑编辑器，检查旧项不可写入和新项可插入。上述分层用例没有串起真实后端撤权与整套工作台，实际同库切换、重同步、其他使用方和性能影响仍待 Lead 验收。独立笔记通过稳定 search 直接调用 RichMarkdownEditor，没有传入 pages，本次未改其候选通知方式，选择时同样复核。

### 未运行项

按 task01 由 Lead 独占验证额度。未运行单测、E2E、类型检查、lint、构建、安装、打包、截图、性能或全量验证，不记通过。未派发、合并、推送、清理或编辑清单。

### 待 Lead 验证

按本机资源约束逐项串行运行，应用 E2E 使用对应候选的应用制品。新增 Electron 用例使用独立的编辑器测试页。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run packages/editor/test/compact-agent-highlight.test.tsx
pnpm exec vitest run plugins/tasks/test/task-references.test.tsx
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm --filter @huhu/editor run typecheck
pnpm --filter @huhu/plugin-tasks run typecheck
pnpm --filter @huhu/editor run build:harness
pnpm exec playwright test -c playwright.vendor.config.ts packages/editor/test/e2e/sp6.spec.ts -g '紧凑编辑器的 @ 菜单随索引就绪和撤权更新，旧行不能写入草稿' --workers=1 --retries=0
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'ACC-TK-06' --workers=1 --retries=0
pnpm e2e tests/e2e/knowledge/editor-compact-commands.spec.ts -g 'OP-D18' --workers=1 --retries=0
pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'H05 收件想法' --workers=1 --retries=0
pnpm e2e tests/e2e/workflows/archives-tabs.spec.ts -g 'E05 档案附件' --workers=1 --retries=0
pnpm e2e tests/e2e/knowledge/journey.spec.ts -g '用户完整路径' --workers=1 --retries=0
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md)。

# 票 02 A 部分执行回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g3（Windows 全局 herdr-core，codex-impl-c）
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report02.md
- 业务票据 — D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\tasks\02-create.md
- 业务验收报告 — 尚无，由 Lead 在整合后登记。本轮未创建验收目录。
- 执行结果 — done，A 部分交回，待 Lead 验收

## 成果与运行指针

- 工作目录 D:\Document\code\huhu，基线 93ad02760b728577cff26bc57c62679968165d89。17 个业务文件的变更留在共享工作树，其中 packages/ui/src/styles/overlays.css 为新文件，合入时需一并纳入。未提交，未改 manifest、业务票据或其他 worker 的交付。
- AppShell 第二排按专注模式、快捷新建、主题与通知排列。窄屏工具栏也在内容上方，打开功能标签的加号保留。原 HomeQuickActions 只挂载在外壳。首页移除悬浮球、重复新建按钮和收件箱统计，活动时间改用工作台时区和 formatVaultInstant。保留先前对 .shell-about-hero h1 的清理。
- 按 G1 在全局加号展示新建任务、新建笔记、记一笔。插件可见、命令已注册、写能力可用且库可写时才提供相应入口。无可用项时隐藏。任务与账本使用所属命令，跟踪目标表单的提交和取消，取消时经离开检查返回来源模块与触发按钮。
- FloatingActionMenu 统一向下，使用具名 popover 与按钮组、方向键、Home / End、Esc 回焦、Tab 离开、外点及重复点击关闭。按 Modern Web Guidance 的 search 和 retrieve 核对焦点、锚定和减少动效。支持时使用 position-area，回退按触发器和可视视口定位，空间不足时限高滚动。复用动效令牌，每项 320ms、相隔 55ms，关闭时取消动画。shell.css 通过 layer(components) 引入授权路径内的新样式。
- 笔记服务新增 quick-note 内置模板，正文含标题、想法、来源、下一步。全局“新建笔记”可选择空白、速记收集、会议纪要、项目计划或每日笔记。命令面板的“速记收集”和 Mod+Shift+N 预选速记，Mod+K 保持。表单确认后调用 notes.create，同名保留输入，取消不写入，保存后通过 requestOpenPath 打开普通笔记。
- 已更新 plugins/notes/test/service.test.ts、packages/workbench/test/command-palette-search.test.tsx 和 tests/e2e/workflows/p7-shell.spec.ts。后者新增“全局新建直达任务与速记”，覆盖键盘、任务取消与保存、两种笔记、重名、记账、重载读回及窄屏减少动效，另调整原 U03 菜单用例。
- 终端核对结果为 git diff --check 限定本轮路径返回 0，TypeScript createSourceFile 解析 15 个 TS / TSX 文件及 PostCSS parse 解析 2 个 CSS 文件均无语法错误。新 CSS 另查行末空白。无运行截图或附件。

## 未运行的验证

按 task02.md 未运行 Vitest、E2E、typecheck、lint、build、打包或视觉取证。语法解析不能确认类型、运行时行为和像素效果。请 Lead 按资源约束串行验收。

- pnpm exec vitest run packages/workbench/test/command-palette-search.test.tsx
- pnpm exec vitest run plugins/notes/test/service.test.ts
- B 部分整合后另跑 pnpm exec vitest run apps/engine/test/public-host.test.ts
- pnpm e2e tests/e2e/workflows/p7-shell.spec.ts -g '全局新建直达任务与速记'
- 同一 spec 的“P7 U03 工作台菜单、键盘与专注模式可返回”也有调整。请隔离桌面验证。浅深色、1366×850 与 390×844、弹层连点及焦点、只读库、受限 Web、插件热停用、离开保护、已有账本与无账本，以及编辑重开仍待实际核对。

## 阻碍与接续

A 部分无执行阻碍。以下为写入边界和 B 部分接续点。

1. packages/workbench-app/src/workbench.tsx 仍导入 QuickActionsProvider 并传入 onOpenCapture，仍注册 inboxUi、处理 capture 搜索命中。保留宿主正在使用的 Provider 导出和回调参数类型，运行时不读取该回调。plugins/inbox/src/ui/InboxModule.tsx 仍查询 inbox.capture，当前动作表没有该动作。请 B 同步移除宿主回调及其类型、注册、路由、AppShell 的 inboxPane、剩余文案及整包契约。未改 workbench-app、inbox、contracts 或 apps/engine。
2. 现有 notes.new 命令没有预选模板的参数。全局入口按已注册的命令过滤，表单在工作台中共用并直接走普通创建能力。插件内部独立的模板下拉与模板路径识别仍在 plugins/notes/src/ui/i18n.ts、NoteDialogs.tsx、explorer/filesDeps.ts 内，均超出本轮范围。若要求从知识库内部原生新建表单也能选速记，需一并补入 quick-note 选项及内置模板判断。插件自带的空状态和任务卡操作也未越界改动。
3. 原浮球 CSS 在 packages/ui/src/styles/components/floating-actions.css 和 packages/workbench/src/home/dashboard.css，均不在授权路径。旧根类和停靠点已无实例。后续清理旧选择器时保留当前复用的 .hu-floating-action-shape 与 .hu-floating-action-label。
4. packages/workbench/test/dashboard-quick.test.tsx 和 tests/e2e/workflows 下的 ledger.spec.ts、u03-home.spec.ts、workbench-baseline.spec.ts 等仍有旧浮球、菜单角色或捕获用例，需 B 按语义清理。p7-shell.spec.ts 中健康中心用例仍用 inbox.capture 生成事件，导览仍有旧场景名，随删包替换。尚未对全仓 Inbox 做删除或验收。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 定向单测验证：`plugins/notes/test/service.test.ts`（49 passed, 1 skipped）、`packages/workbench/test/command-palette-search.test.tsx`（17/17）全部通过。
- 接续登记：由 Lead 将新建 `packages/ui/src/styles/overlays.css` 合并入 `packages/ui/src/styles/components/floating-actions.css` 并移除废弃旧浮球规则与 `shell.css` 额外 import；其余全仓 `plugins/inbox` 删包、`workbench-app` 清理与 `notes/ui` 内建模板选项同步在票 02 B 部分统一收口。

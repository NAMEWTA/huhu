# Stage 1 Pass 5 · t27n 回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端与任务 — `t27n` · [task02.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task02.md)
- 回执 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report02.md`
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency@90ef435e`。本任务改动留在工作区供 Lead 提交。
- 执行结果 — `done`。三个待修项已处理，4 个定向单测文件共 24 项通过，实机复验待 Lead 运行。

## 三项处理结果

1. **mail-rows · 写信关闭后的草稿。** Pass 4 的 `test.trace` 中，点击「关闭写信」的 `pppy@208` 动作完成，随后的主题隐藏断言超时。填过主题后，`MailComposer.requestClose()` 按既有约定打开「丢弃草稿？」确认框，选择「保存草稿并关闭」才会保存并关闭。U06 验收记录明确写出继续编辑、保存或丢弃三种选择，M-06 要求保存成功再关闭，失败时保留编辑器。修正用例以实际操作确认框，检查初始焦点在「继续编辑」，选择保存，核对两个对话框均关闭且草稿列表只有一份对应草稿，然后继续原有窄屏阅读路径。[Pass 4 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/mail-rows.log) · [MailComposer.tsx:398](/home/wta/projects/huhu-program-work/plugins/mail/src/ui/MailComposer.tsx:398) · [MailComposer.tsx:686](/home/wta/projects/huhu-program-work/plugins/mail/src/ui/MailComposer.tsx:686) · [U06 验收记录](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U06-mail.md:10) · [Mail M-06](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/spec.md:27) · [mail.spec.ts:907](/home/wta/projects/huhu-program-work/tests/e2e/workflows/mail.spec.ts:907)
2. **ledger-u05 · 窄屏勾选流水。** Pass 4 的 `test.trace` 已走完桌面及宽 Web 的组合筛选、CSV 下载和移除筛选。进入 580px Web 后，窄态按钮已可见。最后一个未完成的操作是 `teqo@225` 的 `check()`，约在 8.1 秒发出。浏览器的 `1-trace.trace` 反复记录 `<aside aria-label="模块侧栏"> intercepts pointer events`，挡住了「选择第 1 行」。外壳在 700px 以下按约定让打开的侧栏覆盖内容，同文件的窄窗预算场景也通过「收起导航」进入内容区。用例现在先收起侧栏、确认其隐藏，再操作原复选框与筛选对话框。[Pass 4 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/ledger-u05.log) · [shell.css:1707](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/shell.css:1707) · [AppShell.tsx:403](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/AppShell.tsx:403) · [账本现有窄窗用例](/home/wta/projects/huhu-program-work/tests/e2e/workflows/ledger.spec.ts:554) · [ledger.spec.ts:1663](/home/wta/projects/huhu-program-work/tests/e2e/workflows/ledger.spec.ts:1663)
3. **acc-board · 首页看板缩放几何。** Pass 4 原始日志记录偏差 **4.703125px**，阈值仍是 2px。追踪确认此前的拖动横移通过，缩放阶段的鼠标横移是 942→1162，即 220px。由 6 列和 12px 间距反推，当时网格宽 1308px。1430px 视口扣除 56px 图标栏和两侧各 28px 内边距后是 1318px，与实机跨度相差 10px，符合细滚动条出现时的内容宽度变化。用安装的 react-grid-layout 2.3.0 直接重放，三列卡片在 1318px 时为 653px，在 1308px 时为 648px，1308px 的四列宽为 868px。旧 CSS 会给卡片宽高做 200ms 插值，测试在点编辑后约 50–70ms 读取原卡片。宽度插值是 4.703125px 偏差的最符合证据的解释。原追踪没有保存逐帧尺寸，实际偏差仍需实机复验。修复在首页滚动容器预留滚动条空间，并让宽屏卡片宽高立即跟随网格尺寸，仍对未操作卡片的位移做过渡。缩放卡片、预览框和释放落点继续使用已有网格计算。验收脚本及其 2px 阈值由原用例验证。[Pass 4 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/acc-board.log) · [HomeModule.tsx:116](/home/wta/projects/huhu-program-work/packages/workbench/src/home/HomeModule.tsx:116) · [shell.css:3415](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/shell.css:3415) · [RGL 默认过渡](/home/wta/projects/huhu-program-work/packages/workbench/node_modules/react-grid-layout/css/styles.css:5) · [DashboardGrid.tsx:60](/home/wta/projects/huhu-program-work/packages/workbench/src/home/DashboardGrid.tsx:60) · [DashboardGrid.tsx:203](/home/wta/projects/huhu-program-work/packages/workbench/src/home/DashboardGrid.tsx:203) · [dashboard.css:4](/home/wta/projects/huhu-program-work/packages/workbench/src/home/dashboard.css:4) · [dashboard.css:42](/home/wta/projects/huhu-program-work/packages/workbench/src/home/dashboard.css:42) · [CSS Overflow 规范](https://drafts.csswg.org/css-overflow-3/#scrollbar-gutter-property)

## 验证

| 单文件命令 | 结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/dashboard-grid-sort.test.tsx` | 5/5，包含宽屏缩放预览在松手后保持同一尺寸。 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/dashboard-layout.test.ts` | 6/6 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/mail/test/drafts-engine.test.ts` | 2/2 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx` | 11/11，包含窄窗筛选取消、Esc 与已选行。 |

三份改动文件的定向格式检查与 `git diff --check` 通过。已使用打包依赖中的 `calcGridItemPosition` 重放两种宽度的网格尺寸。本任务的验证进程已退出。

## 未运行验证与 Lead 接续

按任务约定，未运行 E2E、构建、打包、全仓类型检查、lint、knip 或图形界面。由 Lead 在整合候选上串行复验。额外列出既有看板拖动用例，覆盖同一过渡 CSS 的跨格落点。

```sh
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '邮箱账号行独立刷新与管理两个账号'
pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'U05 桌面与 Web 组合类型和账户多选'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '首页看板：宽屏拖动与缩放预览保持草稿'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '首页看板：跨格停住时预览与松手落点一致'
```

## Modern Web Guidance

- **`css-layout`** 我在首页滚动容器上应用 `scrollbar-gutter: stable`，保留 `overflow: auto`。按 “reserve space for scrollbars and prevent layout shifts when content grows”，编辑导致内容变高时，滚动条槽也已计入网格宽度。[CSS Overflow 规范](https://drafts.csswg.org/css-overflow-3/#scrollbar-gutter-property)

## Lead 验收

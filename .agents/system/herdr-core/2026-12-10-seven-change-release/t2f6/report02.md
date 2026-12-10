# UI09 三处焦点传播与 UX12 实跑反馈回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release
- 本机 Core — t2f6，Lead t2dd，[task02.md](task02.md)
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix
- 状态 — done，实施已交回，运行验收由 Lead 调度。
- 前序基线 — 9bad8b8ed10ddb2c96241439fa68e5c6e22848fa
- UX12 修复 — 8b37229a31b4fe6a17b4aedc0b0043854a0fc8f0
- UI09 与交付 HEAD — ba578f239712f1b3cbb60a947e25d32f67a5b874

## UI09

从 t3-ui-01-controls.spec.ts 迁出既有三按钮用例到 tests/e2e/workflows/ui09-focus-token.spec.ts。原用例只有桌面，邮件通过脚本 focus，恢复宽度也未逐处核实。t3-ui-06-modules.spec.ts 覆盖列表操作与窄屏回焦，knowledge/theme-ok-tokens.spec.ts 覆盖主题与编辑器样式隔离，均不包含双宿主单值扰动。保留原用例的外观重置、禁用提交、圆形轮廓、按钮名称与一次写入断言。

每端使用独立临时 Vault。只对默认关闭的 Mail 显式启用，Tasks 跟随清单默认。Chromium 使用真实公开 Host 和 Web Key。默认密度下从相邻控件按 Tab 到设置「恢复默认外观」、邮件「邮件设置」及任务「添加任务」。沿用 UI01 的邮件工具栏样本。每轮采集实际键盘焦点、根 token、outline 宽度/样式/颜色/偏移、主题、模式、密度与视口。仅向当前页面的根规则临时覆盖 --focus-width，2px → 4px → 2px。删除覆盖后逐处对比原始值。每端关闭浏览器或 Electron，使用现有 Vault 清理函数。

定向命令为 `pnpm e2e tests/e2e/workflows/ui09-focus-token.spec.ts --workers=1`。单端可加 `-g 'UI09 Electron'` 或 `-g 'UI09 Chromium Web'`。通过时每端附件分别为 Electron-focus-width.json 和 Chromium Web-focus-width.json，各含三阶段 × 三处共 9 条实际测量。失败时保留已测条目。新用例自身没有截图目录开关。

## Lead 实跑反馈

- clipboard-isolated.log:504 记录旧 U1 用 toHaveValue 检查 option 的失败。修后通过动作 option 的名称及 value 属性核对桌面固定终端命令，在 Web 核对该动作缺席。
- visual-template-results 下 trace.zip 记录模板动作已选中，但触发值实际是 JSON 编码的字符串。修后同时核对任务提醒动作 ID、当前选项「一次」和其真实 value 属性。截图成功或失败后，清理仅对本用例临时 Vault 中仍打开的「新建计划」按 Escape，经已有「放弃更改」确认关闭草稿，再关闭 Electron。构图仍在关闭前采集。
- 复验模板时指向全新的 HUHU_SHOTS_DIR，执行 `pnpm e2e tests/e2e/visual-audit.spec.ts -g 'ux-automation-template$' --workers=1`。复验 U1 时设置 HUHU_U0_DESKTOP_APP 指向候选 apps/desktop，然后执行 `pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U1 Inbox' --workers=1`。

## CI 与截图证据

.github/workflows/ci.yml 的 verify 在三个系统运行 pnpm e2e 并发布 test-results/journeys.json。工作流未设置 HUHU_SHOTS_DIR。screenshots、visual-stage1、visual-stage3、visual-audit 四份 spec 均在该变量缺失时调用 test.skip。ux-matrix 另检查 Linux 与 HUHU_U09_DESKTOP_APP。核对具体候选时区分三种情况：

1. 收集错误可以导致整组没有执行记录。已收集并跳过的用例在 journeys.json 对应用例 results 的 status 为 skipped，并可查看 skip 注记。
2. visual-audit 导航失败时捕获异常、记录 visual-audit-failed 并尝试生成 .app.FAILED.png。即使测试进程退出成功，这类图仍为失败证据。清理阶段还可能超时使测试失败。
3. 构图成功需在本轮新目录按预期 ID 对齐 .app.png，并核对 FAILED 图、附件与失败注记。图像比对另由同候选视觉验收完成。此处核对的是仓库配置与 Lead 提供的本机日志，没有查询具体远端 CI 运行。

## 已核对及未运行

本次四份变动 TypeScript 文件经 TypeScript createSourceFile 解析均为零语法诊断；git diff 9bad8b8ed --check 通过，工作树干净。已执行 Modern Web Guidance 的 search/retrieve，焦点由实际 Tab 进入并测量 :focus-visible。未自行运行单测、E2E、构建、全仓类型检查和截图，报告中没有新候选的实测宽度或截图通过结论。

## Lead 验收

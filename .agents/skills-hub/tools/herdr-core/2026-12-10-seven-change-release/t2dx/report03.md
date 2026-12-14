# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report03.md`
- 业务验收报告 — [#21 09 分票证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/09-deep-links-and-h5.md)
- 执行结果 — done，交回 #21 09 的 HomeCLI 切片。

## 成果与运行指针

- 工作树 `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-homecli-navigation`，基线 `e31f83772f1224eabeb10350f4638fad9ecd99fd`，交付提交 `c48e977d1472ca5548a54473657101bfde9c757f`，工作树干净。基线含 #28 03 提交 `1b60ace8`。
- [HomecliModule](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/plugins/homecli/src/ui/HomecliModule.tsx#L344) 复用 `useWebSelection`，浏览器只保存当前 Vault 的工作区 ID、布局分栏与会话 ID。支持 `/homecli/<space>`、`/homecli/<space>/session/<id>` 与 `/homecli/<space>/pane/<tab>/<leaf>[/<id>]`。读回前核对可见工作区、布局归属和会话归属。已移动会话按原 ID 找新分栏，仍可访问的未入布局会话打开原会话预览，失效目标显示原因。回退、前进消耗原历史记录。手机的「返回会话列表」打开现有抽屉并把焦点交回原 Space。
- [ScopedTerminal](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/plugins/homecli/src/ui/ScopedTerminal.tsx#L114) 与 [LiveWorkspaceTerminal](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx#L145) 沿用 SSH 的 `MobileTerminalControls` 和终端 WS 当前输入授权。手机当前分栏或已授权的独立会话显示 Host、文本、粘贴、Ctrl、Esc、Tab 与方向键。观察、暂停、隐藏或失去授权时收起。新增样式只约束手机控制条和它占用终端的高度。既有公共能力、批准与凭据边界、SSH、Tasks、boot、#28 启动菜单保持原代码。
- 按 P2 `9ea7d6ddbf62` 签收范围和 Modern Web Guidance 的历史恢复、焦点及中文组合输入要求复用已有浏览器路由、抽屉与共享输入表单。未引入新的浏览器 API。

## 验证与接续

- 通过共享锁执行 `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`。最终 45/45 通过，启动时可用内存 26.3 GiB。覆盖深链优先于本机记忆、原会话和分栏定位、浏览器前进后退无新增历史、返回原 Space 焦点、失效链接不挂接别的终端、中文一次提交、控制键及观察、暂停、隐藏。首轮发现返回总览时可能读到未绑定当前 Space 的已有布局，已在视图入口校验工作区归属并复测。定向测试终端均已回收，暂存差异检查通过。
- 给 Lead 的 Playwright 用例为 `pnpm e2e tests/e2e/workflows/h5-navigation.spec.ts -g 'HomeCLI 手机深链回到同一分栏，仅控制者可以使用输入条'`。用真实浏览器与既有终端授权覆盖地址同步、刷新、前进后退、同会话观察者、中文粘贴、Ctrl+M、横屏断点及返回焦点。原文件断言保留。按派发仅编写，未执行。真实 Android/iPhone、公开宿主端到端、全仓检查、构建及视觉验收未运行。
- #28 07 独立接续原 `tests/e2e/agents/linux-environment.spec.ts` 的「Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core」。它仍用旧预览对话框找纯普通配置。#28 本机菜单现经常规入口； [task02 回执](report02.md) 已给对应独立新旅程。

## Lead 验收

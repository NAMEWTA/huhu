# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report01.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\09-terminal.md（Lead 维护，本轮未编辑）
- 执行结果 — done（实施交回，待 Lead 验证与验收）

## 成果与运行指针

Windows 本机默认 Core，HC_TERMINAL_ID=t1d8，已核对 topic.md、manifest.tsv 的 active 行与原派发单。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。派发基准 322fd662bca4ea78c0fdf8167bcf8eb9c6ccd0fc。共享检出先有首页提交，实际父提交 88a325f675b2e1e4b2792272fe112e66bbd129f6。本轮提交 **9cd086e3630fe741e2ecc4049a182b4504af9c35**。使用 git -c core.symlinks=false commit --only -- 逐文件列名，git show 核对该提交只含以下 17 个文件。未合并、推送、派发或清理。无附件，源码观察随终端和回执交回。

对照主树 U09 原票、handoff、P7 确认与 HomeCLI 历史原型、J10、旧 t2s9/report05 和 t2rq/report02、report03。Modern Web Guidance 已执行 search 与 retrieve，保留拖放之外的键盘选择和原处归焦。

- 本机显式选择的修订在宿主重新解析后比较，正文读取复用原文件打开前后检查。补充原地追加、读取中变化、旧修订固定与对话搜索反例。
- 整机范围遇到次级项目摘要或工作树列表失败、空清单时，跳过该项目并保留其目录边界，防止父项目认领。新增临时 Git、嵌套检出和 Pi 日志用例，先阻断工作树查询，再刷新核对 checkoutRoot。
- 复用 WorkspaceTarget 和布局放置逻辑，远端历史确认支持指定窗格四向分栏、空分栏和新标签，启动前检查版本、位置与容量，重试绑定原位置。中心和标签栏默认新标签，不能分栏的边缘会提示。目标机仍要求手动确认原进程未运行。新增模拟 Core 的真实拖放、取消、左侧分栏和重试用例。
- 定位时核对会话、终端和进程代次，恢复已收起标签、焦点和 Web 路径。无布局的活动会话从工作台进入已有预览，可接回原进程。已变更代次拒绝定位。目标端切到其他窗格会解除遮挡该窗格的缩放。Pi 夹具增加 Windows 批处理入口。

### 交付文件

- plugins/homecli/src/engine/capabilities.ts
- plugins/homecli/src/engine/history/history-capabilities.ts
- plugins/homecli/src/engine/index.ts
- plugins/homecli/src/engine/target-workspaces.ts
- plugins/homecli/src/ui/HomecliModule.tsx
- plugins/homecli/src/ui/TargetHistory.tsx
- plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx
- plugins/homecli/src/ui/history/HistoryPanel.tsx
- plugins/homecli/src/ui/history/catalog.ts
- plugins/homecli/test/history-catalog.test.ts
- plugins/homecli/test/history.test.ts
- plugins/homecli/test/target-workspaces.test.ts
- plugins/homecli/test/tool-exposure.test.ts
- plugins/homecli/test/workbench-motion.test.tsx
- tests/e2e/agents/homecli-machines.spec.ts
- tests/e2e/agents/homecli-workbench-tools.spec.ts
- tests/e2e/agents/u09-homecli.spec.ts

## 阻碍与接续

无实施阻碍。未接触真实远端或凭据。跨机同路径、撤权竞态、真实远端运行状态及触屏操作仍需 Lead 在授权的隔离环境核对。远端宿主没有提供原生会话活动状态，人工确认不能证明远端不存在重复进程。移出布局的本机会话先预览，放回标签或分栏仍须用户选择。没有新增持久化布局或还原已删除布局树。旧 U09 结果不代表本提交通过。

### 未运行的验证

按 task01.md 由 Lead 独占验证额度。本轮未运行任何单测、E2E、类型检查、格式、lint、knip、安装、构建、打包、服务、截图或实机验证。建议 Lead 复核资源门槛后在整合版本逐项串行执行，定向用例如下。

```powershell
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/homecli/test/history.test.ts
pnpm exec vitest run plugins/homecli/test/tool-exposure.test.ts -t '桌面读取历史|Pi 历史绑定指定 Space'
pnpm exec vitest run plugins/homecli/test/history-catalog.test.ts
pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts -t '目标历史启动|同一启动请求并发'
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx
pnpm e2e tests/e2e/agents/u09-homecli.spec.ts -g 'U09'
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g 'U09 目标机历史|homecli 同名远端历史'
pnpm e2e tests/e2e/agents/homecli-workbench-tools.spec.ts -g 'hc05 从所选工作树恢复原生历史|hc05 同标签跨检出'
pnpm e2e tests/e2e/agents/hc10-change-graph.spec.ts -g 'hc10 工作区图谱'
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01 工作区提交图谱'
pnpm e2e tests/e2e/visual-stage3.spec.ts -g 'stage3-graph'
```

## Lead 验收

已核对交回与提交，清单 done 表示实施交回。见主树 2026-12-12-workbench-ui-ux/evidences/09-terminal.md。Lead 补测，复用 t1d8 推进 U14。

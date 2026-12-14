# #25 03 插件贡献首次加载回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2d1`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d1/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d1/report01.md`
- 业务验收报告 — 由 Lead 汇入 `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/evidences/03-management-projection-and-dependencies.md`
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

改动在共享检出 `/home/wta/projects/huhu`，基线按派发单为 `d1d69497`。任务初读时并行调用了一次只读 `git status`，索引、分支和提交由 Lead 管理。

- 等待当前 Vault 列表时，注册表只公开 `kernel` 的模块、命令、设置和可执行卡片。空列表表示已经确认当前无可用插件。固定卡片待结果期间使用既有加载占位，结果到达后继续检查卡片读取权限。[ContributionRegistry](../../../../../../packages/workbench/src/contributions.ts) · [HomeModule](../../../../../../packages/workbench/src/home/HomeModule.tsx)
- 原注册表跨端点保留过滤结果，同 Vault 更换端点时原 QueryClient 也会给观察者旧数据。现在注册表和查询缓存按连接代次建立，导航 store 随工作台保留。原事件流重连仅使旧查询失效，等待响应时仍显示原列表。现在重连精确重置 `plugins.list`，取消断线前的请求并重新读取。插件状态事件引发的后台刷新保留最近确认的展示。沿用既有外观绑定。[WorkbenchApp](../../../../../../apps/desktop/src/renderer/workbench.tsx)
- 已复核 Modern Web Guidance 检索记录，复用卡片的状态占位。[search 记录](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-guidance-search.log) · [retrieve 记录](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-web-guidance.log)

通过批次 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行验证，5 个文件、36 个用例通过。

| 文件 | 通过数 | 日志 |
| --- | ---: | --- |
| [apps/desktop/test/workbench-plugin-filter.test.tsx](../../../../../../apps/desktop/test/workbench-plugin-filter.test.tsx) | 1 | [最终日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_workbench-plugin-filter.test.tsx.1796482401757968328.log) |
| [apps/desktop/test/settings-pages.test.ts](../../../../../../apps/desktop/test/settings-pages.test.ts) | 7 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_settings-pages.test.ts.1796482326227632369.log) |
| [packages/workbench/test/ui-store.test.ts](../../../../../../packages/workbench/test/ui-store.test.ts) | 11 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_ui-store.test.ts.1796482229371057515.log) |
| [packages/workbench/test/dashboard-draft.test.tsx](../../../../../../packages/workbench/test/dashboard-draft.test.tsx) | 5 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_dashboard-draft.test.tsx.1796482379877659870.log) |
| [plugins/ssh/test/home-widget.test.ts](../../../../../../plugins/ssh/test/home-widget.test.ts) | 12 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_home-widget.test.ts.1796482363825254223.log) |

新增用例渲染生产 `WorkbenchApp`，控制 HTTP 响应和 WebSocket 状态，覆盖首屏延迟、SSH 固定卡片等待及业务读取、响应后可用贡献、后台刷新保持展示、重连忽略迟到的旧响应、同 Vault 更换端点与切换 Vault。

## 阻碍与接续

- 当前生产 `plugins.list` 提供 `state`，工作台据实际的 `state === "active"` 放行。`runtimeState` 和 `reasonCode: "awaiting-activation"` 待 02→03 生产接线后的统一投影提供，届时整批切换消费者。03 的完整状态、真实启动与外部安装按派发顺序接续。
- 未运行真实 Linux Electron、公开 Host 浏览器复验、Playwright、全量套件、类型检查、构建和打包。Lead 可用既有脚本在真实入口复验延迟列表，浏览器脚本选择 `after` 模式。[浏览器脚本](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-workbench.mjs) · [Electron 脚本](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-electron.mjs) · [浏览器修复前日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-before.log)
- 本切片启动的定向测试均已退出。

## Lead 验收

已核对 `0cd957c9b5a2e787bb7d18ad88a6411640346e36` 的改动和五份定向结果。Linux 真实浏览器和 Electron 均确认首屏保留内核入口，列表返回后只恢复应显示的业务入口。浏览器另验了真实事件连接的断开、重连与后台刷新。测试文件格式在 `814c2642363688de35738051e93842d3507becaf` 整理，同一用例复跑通过。已回收本 worker。[业务证据与前后截图](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/03-management-projection-and-dependencies.md)

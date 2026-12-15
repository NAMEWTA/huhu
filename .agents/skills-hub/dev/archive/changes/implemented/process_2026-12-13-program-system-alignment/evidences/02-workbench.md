# 02 · 收件、任务和档案

[原票](../tasks/02-workbench.md) · [组合用例](../../../../../../../../tests/e2e/workflows/alignment-workbench.spec.ts) · [U06](../../feature_2026-12-12-workbench-ui-ux/evidences/06-inbox.md)

2026-12-14，Windows。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/tasks/02-workbench/，各轮含 head、changes、argv、run.log、report.json、exit。独立 Chromium 触控仿真与 Electron，关闭 Playwright trace，单 worker、零重试。

- win-inbox-1 两例停在触控切换已整理后打开来源。win-inbox-2 等分类切换完毕后两例均可打开，任务返回未达到命中标准，档案超时。win-inbox-3 任务返回尺寸小于 44，九点中右下角点到标题，档案启动超时。
- win-inbox-4，a91ae144f3dd77c8b1aafb965d33ae99eb422caf，1/2。任务完整通过。模拟丢弃首次成功回执后仍只有一个目标，按原 ID 打开、输入法合成、390/819/820/821 像素往返保持焦点和草稿。验证前插、分类、依赖图、返回按钮九点、跨端保存与磁盘、断线回放和撤权后拒绝写入。档案中左侧笔记列表对话框拦下对“校样”文件夹的触摸。
- win-inbox-5，2ec8ceabc7629a88d5ba0fcae889b50caba6276e，仅选档案 1/1。档案路径恢复修复和 27 项单测见 U06。重名不覆盖，重试不重复建档。字段、Markdown 正文往返、校样子目录和三种文件均经桌面落盘和 Web 读回，文件树可见，原收件保留来源，撤权后附件读取被拒绝。
- 两例须在冻结候选集中复查。插件启停、动作打断、减少动效及 UX12 性能另验。

### Windows 档案补验

7350e4b347e0178d859a9d06f910ec309f4963aa 重新构建 0.0.5。tasks/02-workbench 下 win-session-archives 4/4 通过，含退出、换库、手动保存和取消返回目标。win-archives-tabs 6/6 通过，含真实目录、Markdown 与档案视图写回、重载、删除、附件和反链。

### Windows 批量状态复核

f1f70fe92 完整套件中，前置解锁及复制分类两项未等到引擎就绪。采用现有 20 秒就绪等待，前者在 dev-f1f70fe92/01-lead 通过，后者到达批量移动后，在第一项刚完成时读取第二项仍见原分类。03-lead 改为同时轮询两项的最终位置，解锁、批量完成和重开、两项移动到未分类、追加顺序、拒收与恢复按原要求通过。

### 整合复查

3dffbba2f 的 mapping/rows.json 中 archives-tabs 10 条、session-archives 4 条原构建通过。T3 在未修正的窄屏中露出删除侧，任务标题只见 81.557%。controls-red-0 复现，controls-green-0 共 23 项通过。11-fixture 的 T3 检查同一任务完整标题入视口、详情和窄屏回焦，同时覆盖 Inbox、Mail。因现场原生存储不可用，该条只计隔离凭据副本。

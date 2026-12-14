# Wave 5 A · UX04 / UI07 壳层与首页派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release
- terminal_address — t2dv
- task — task04.md
- 执行结果 — done
- 检出 — /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion
- 分支 — batch/seven-wave5-a
- UX04 交付头 — `7ba5924697b0a89905a83ec02846e54a71e97a44`
- 原票 — UX04 与 UI07 的两端壳层和首页部分

## 交付

- 由正式 #21 09 后继 `ba34e205` 建分支，合入 `e300012e` 与 Lead 复核接收的 `9b8941e7`。产品提交 `e558bcb1`。专用消费迁移 `26d9c503`，壳层夹具迁移 `81b06f34` 与 `7da9a2bc`。
- 两端由 WorkbenchApp 挂同一个自适应反馈组件，移除退出保存、提醒、设置、Tasks、Inbox 的局部实例。退出保存仍在对应资料库读取和确认回执。Mail/Ledger 的局部挂载与嵌入编辑器的第三方挂载已通知 C，须随其交付汇合后完成唯一宿主验收。
- 桌面窗口从首帧就绪开始显示，最小宽为 820px。资料库切换通过现有 preload 和 React 更新当前资料库子树，干净路径直切，脏稿选择与备份门禁仍经模态。新建、示例、导入在非空父目录使用新子目录。专用启动页 E2E 检查原文件内容、新目录元数据与实际打开结果。
- 命令面板复用锚定结果浮层，单字中文可查，查询期间保留旧结果且防误开。快速捕获保留取消时的草稿，保存期间阻止重复提交，成功反馈可直接打开收件项。首页欢迎卡可关闭，布局备份与恢复移入编辑入口，习惯支持五秒撤销，通知使用资料库时区与可复用列表。外观、抽屉与回焦用同一核心状态。Web 补安全区、320px 与 390px 布局、网页访问密钥与保留退场的会话对话框。前端实现经过 Modern Web Guidance 的 search 与 retrieve。
- 壳层授权范围内已迁移专用 E2E。其他写者的清单已交 Lead。Notes 三份已由 C 接，SSH 和 Mail 的切库断言按域交接。Versioning 的 shell.spec 文件历史用例、acceptance 的资料库文案和干净直切用例、web-host 与 linux-server-package 的登录字段仍需各域写者同步。备份路径继续使用 `svault-switch-confirm`。

## 已运行验证

- 共享锁顺序单文件执行。UX04 共 91 个用例通过。命令面板 13、资料库切换 3、系统动效和通知 12、看板草稿 5、看板目录 9、核心反馈 10、壳层 20、浏览器会话 3、任务反馈 15、工作台贡献 1。系统动效夹具存在既有 React `act()` 与 jsdom `search` 提示。
- 在 `6349e900` 的正式夹具复验 UI02 任务模块 67/67，覆盖原分类、批选、Agent 草稿与既有 `usePlanSubmission`。`git diff --check` 通过。
- 新建分支后首次 `pnpm exec` 随 pnpm 的依赖验证自动对齐检出依赖，日志显示锁文件无变化。工作区未提交依赖清单或锁文件变更。

## C06 资料库往返修复

- `20017543` 的诊断实测中，B 未编辑，但从 B 点最近资料库 A 后，菜单已经退出，切换框显示一条脏稿。A 的 Notes 会话需要等待重连而继续保留注册，壳层之前会跨资料库读取登记。记录见 `c06-diagnostics-results` 的「资料库切换状态」附件。
- `7ba59246` 将退出登记绑定到当前桌面资料库或网页会话，保留 A 的注册供回库恢复。桌面子树拒收其他资料库的端点，壳层丢弃旧资料库尚未完成的退出检查。Notes 源文件和原始断言未更改。
- 修复后定向通过切库 5/5、壳层 20/20、工作台贡献 1/1。其中两个新增用例核对旧脏稿隔离、回库后恢复原归属，以及旧检查不能读取新库。
- 整合制品 `78866761` 通过双草稿 C06、ACC-WB-03 和独立 UX04 桌面往返。单草稿 C06 已进入 A，并从 `notes.draft.get` 验到内容。该轮在 `reopenFromSearch` 停于旧搜索容器定位。日志 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux04-scope.log`。
- Lead 在同一实际构建 `78866761` 上以定位修正 `54c84dc3` 复验单草稿路径，完整通过回库、重新打开笔记和恢复草稿。两条 C06 草稿路径合计 2/2。日志 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/c06-palette-retry.log`。

## Lead 验收

- `tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04 Electron'` 验证实际窗口 820px 下限、捕获草稿与一次保存、一次反馈、干净资料库切换保留同一文档。
- `tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04 公开 Web'` 验证网页访问密钥、320px/390px、44px 导览目标、通知抽屉与 819px/820px。浏览器仿真覆盖可观察宽度和位置，真实非零安全区留整合验收。
- Lead 在整合制品 `20017543` 上通过独立 Electron 旅程 1/1，核验实际最小窗口宽度 820px、快速捕获单次写入、干净资料库直切保留同一 renderer document。日志 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux04-integrated.log`。
- 同一整合制品中，知识镜像/画板快照、PDF 切库快照和档案慢桥切库三条均通过。日志 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux04-vault.log`。同一日志也记录非空目录创建资料库的实际启动用例通过。公开 Web 阈值由 Lead 接续。
- UX05 / UI07 设置与插件中心沿同检出接续，单独提交和回执。

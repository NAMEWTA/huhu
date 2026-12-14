# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task13.md`
- 完成情况 — UI08 作者指南、设计系统说明及普通动作正反夹具已交付。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-ui-author-guide`。从派发时的 `batch/seven-release` `22a860c74aea1f7d87c4dae9ecf905f5ea9615cf` 开始。交付 HEAD `06ab6590e625245cff01854edcead712248e42cc`，工作树干净。

## 交付

- `skills/huhu-dev/references/builtin-plugins.md` 新增可复制的收件箱采集表单。示例从 `@huhu/ui/controls` 导入 `Button`，用 `Field` 配对可见标签和必填输入，分别处理提交和取消。业务回调接回现有 `inbox.capture` 写入流程，布局由业务容器负责。指南同时说明具名控件、反馈、专业绘图的登记粒度及独立检查命令。[插件作者指南](../../../../../../skills/huhu-dev/references/builtin-plugins.md)
- `.agents/dev/notes/context/design-system.md` 更新共享控件、插件容器样式和登记绘图的归属。对照十个现有插件中的实际用法，包括 Automations 导航、HomeCLI Space、Inbox 表单、Ledger 页面框架和绘图、Mail 分栏、Notes 文件行、Safe 动作、SSH 行菜单、Tasks 快速添加、Versioning 表单。作者检查当前从 `node scripts/check-ui-authors.mjs` 单独运行，根 lint 尚未接入。[现行设计系统](../../../../dev/notes/context/design-system.md)
- `scripts/ui-author-fixtures.test.mjs` 从指南读取原 TSX 和 CSS，将样例接到临时工程的桌面与 Web 入口。在 JSDOM 使用实际公开组件验证空值拦截、可见标签、取消零写入、内容去除首尾空白后提交一次、忙时禁用和拒绝再次提交。反例检查手写按钮及共享按钮圆角覆盖，各自要求 CLI 返回退出码 1，并逐项匹配文件、行列、规则和替代建议。其余作者夹具继续验证专业绘图等已有边界。[定向夹具](../../../../../../scripts/ui-author-fixtures.test.mjs)

## 验证

- 在全机验证锁内仅运行 `node --test scripts/ui-author-fixtures.test.mjs`，最终 4/4。新增指南实例在作者 CLI 中返回 0，两处反例返回 1 且诊断与源码位置一致。
- 前两轮夹具运行分别发现纯 Node 默认解析了 xterm 的 CommonJS 入口、共享 UI 路径未落入临时 JSX 配置。已改用包声明的渲染入口，并让临时配置涵盖真实共享 UI 文件。生产配置维持原版本。
- `git diff --check` 与 `node --check scripts/ui-author-fixtures.test.mjs` 通过。Modern Web Guidance 用于核对表单的原生提交语义、可见标签与动作容器换行。

## #28 05 交接

UI08 作者入口是 `skills/huhu-dev/references/builtin-plugins.md` 的「用具名控件添加表单动作」「登记专业绘图表面」「提交前检查」。设计规范指向该作者示例。#28 05 的产品说明继续在 `README.md`、`docs/mcp.md`、`skills/huhu-guide/` 描述终端输入、启动环境、无人值守、CLI/MCP 协议和凭据；这些路径没有本票改动。根 lint、CI 和实际集成门禁由 Lead 按 C14 接手，指南在切换后再更新启用状态。[#28 05 业务票](../../../../dev/archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/05-docs-huhu-guide-and-mcp-alignment.md)

## 未运行

没有运行全库生产扫描、全仓 lint、类型检查、构建或 E2E。定向夹具观察到的是实际检查器在隔离工程和真实公开控件上的结果，未覆盖完整应用装配和两个生产宿主的视觉走查。
